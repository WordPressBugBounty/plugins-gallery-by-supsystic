/**
 * Gallery list: Apply settings. Copies the look of one gallery or saved preset to the selected galleries or to all,
 * only to galleries of the same type, in batches, with one-click undo (GridGallery_Galleries_Model_BulkSettings).
 */
(function ($) {
  'use strict';

  $(function () {
    var $root = $('#sgg-bulk'),
      $open = $('#sgg-bulk-open'),
      $bar = $('#sgg-bulk-undo');

    if (!$root.length || !$open.length || !window.SupsysticGallery) {
      return;
    }

    var L = $root.data('l10n') || {},
      $dialog = $root.find('.sgg-bulk-dialog'),
      $source = $('#sgg-bulk-source'),
      $hint = $('#sgg-bulk-source-hint'),
      $plan = $('#sgg-bulk-plan'),
      $applyBtn = $root.find('[data-bulk="apply"]'),
      state = { sources: null, plan: null, busy: false, token: $bar.data('token') || '', lastFocus: null, planRequest: 0 };

    function t(key) {
      var text = L[key] || key,
        args = Array.prototype.slice.call(arguments, 1);
      args.forEach(function (value, i) {
        text = text.replace('%' + (i + 1) + '$s', value).replace('%s', value);
      });
      return text;
    }

    // A text for a number: the "…1" variant of the key for one
    function tn(key, n) {
      var args = Array.prototype.slice.call(arguments, 1);
      return t.apply(null, [n === 1 && L[key + '1'] ? key + '1' : key].concat(args));
    }

    function esc(value) {
      return $('<div>').text(value == null ? '' : String(value)).html();
    }

    function post(action, data) {
      return $.post(
        window.wp.ajax.settings.url,
        $.extend({ action: 'grid-gallery', _wpnonce: window.SupsysticGallery.nonce, route: { module: 'galleries', action: action } }, data || {})
      ).then(
        function (response) {
          if (!response || response.error) {
            return $.Deferred().reject(response && response.message ? response.message : t('failed')).promise();
          }
          return response;
        },
        function () {
          return $.Deferred().reject(t('failed')).promise();
        }
      );
    }

    function selectedIds() {
      return $('#gg-galleries-tbody .gg-row-checkbox:checked')
        .map(function () {
          return parseInt($(this).data('gallery-id'), 10);
        })
        .get()
        .filter(function (id) {
          return id > 0;
        });
    }

    function step(name) {
      $root.find('.sgg-bulk-body').each(function () {
        this.hidden = $(this).data('step') !== name;
      });
      $root.find('.sgg-bulk-foot [data-show]').each(function () {
        this.hidden = String($(this).data('show')).split(' ').indexOf(name) === -1;
      });
      $root.attr('data-current', name);
    }

    /* ---------- Source ---------- */

    function fillSources() {
      var kind = $root.find('input[name="sgg-bulk-kind"]:checked').val(),
        list = kind === 'preset' ? state.sources.presets : state.sources.galleries,
        groups = { gallery: [], carousel: [], slider: [] },
        html = '<option value="">' + esc(t('choose')) + '</option>';

      list.forEach(function (item) {
        (groups[item.type] || groups.gallery).push(item);
      });
      ['gallery', 'carousel', 'slider'].forEach(function (type) {
        if (!groups[type].length) {
          return;
        }
        html += '<optgroup label="' + esc((L.groups || {})[type] || type) + '">';
        groups[type].forEach(function (item) {
          html += '<option value="' + item.id + '" data-type="' + type + '">' + esc((item.title || '').trim() || '#' + item.id) + ' (#' + item.id + ')</option>';
        });
        html += '</optgroup>';
      });
      $source.html(html).prop('disabled', !list.length);
      $hint.text(!list.length && kind === 'preset' ? t('noPresets') : '');
      refreshPlan();
    }

    function sourceType() {
      return $source.find('option:selected').data('type') || '';
    }

    /* ---------- Scope and plan ---------- */

    function updateCounts() {
      var selected = selectedIds().length,
        $selected = $root.find('input[name="sgg-bulk-scope"][value="selected"]');

      $root.find('[data-count="selected"]').text(selected ? t('selectedCount', selected) : t('noneSelected'));
      $selected.prop('disabled', !selected).closest('.sgg-bulk-choice').toggleClass('is-disabled', !selected);
      if (!selected && $selected.is(':checked')) {
        $root.find('input[name="sgg-bulk-scope"][value="all"]').prop('checked', true);
      }
      if (state.sources) {
        $root.find('[data-count="all"]').text(tn('allCount', state.sources.galleries.length));
      }
    }

    function refreshPlan() {
      var id = parseInt($source.val(), 10),
        scope = $root.find('input[name="sgg-bulk-scope"]:checked').val(),
        type = sourceType(),
        request = ++state.planRequest;

      state.plan = null;
      $applyBtn.prop('disabled', true).text(t('apply'));
      $hint.text(type ? t('sourceType', (L.types || {})[type] || type) : $hint.text());
      if (!id || !scope) {
        $plan.empty();
        return;
      }
      $plan.addClass('is-loading');
      post('bulkSettingsPlan', {
        source_kind: $root.find('input[name="sgg-bulk-kind"]:checked').val(),
        source_id: id,
        scope: scope,
        ids: scope === 'selected' ? selectedIds() : [],
      })
        .done(function (response) {
          if (request !== state.planRequest) {
            return;
          }
          state.plan = response;
          renderPlan(response);
        })
        .fail(function (message) {
          if (request === state.planRequest) {
            $plan.html('<p class="sgg-bulk-error">' + esc(message) + '</p>');
          }
        })
        .always(function () {
          $plan.removeClass('is-loading');
        });
    }

    function skipList(skip) {
      return (
        '<ul class="sgg-bulk-skip">' +
        skip
          .map(function (item) {
            var reason = item.reason === 'type' ? t('reasonType', (L.types || {})[item.type] || item.type) : t('reason' + item.reason.charAt(0).toUpperCase() + item.reason.slice(1));
            return '<li><span>' + esc(item.title || '#' + item.id) + ' <em>#' + item.id + '</em></span><span>' + esc(reason) + '</span></li>';
          })
          .join('') +
        '</ul>'
      );
    }

    function renderPlan(plan) {
      var n = plan.apply.length,
        html = '<p class="sgg-bulk-plan-main ' + (n ? 'is-ok' : 'is-empty') + '"><i class="fa ' + (n ? 'fa-check-circle' : 'fa-info-circle') + '" aria-hidden="true"></i>' + esc(n ? tn('planApply', n) : t('planNone')) + '</p>';
      if (plan.skip.length) {
        html += '<details class="sgg-bulk-skipped"><summary>' + esc(t('planSkip', plan.skip.length)) + '</summary>' + skipList(plan.skip) + '</details>';
      }
      $plan.html(html);
      $applyBtn.prop('disabled', !n).text(n ? tn('applyN', n) : t('apply'));
    }

    /* ---------- Apply ---------- */

    function progress(done, total) {
      var pct = total ? Math.round((done / total) * 100) : 100;
      $root.find('.sgg-bulk-progress').attr('aria-valuenow', pct).find('span').css('width', pct + '%');
      $root.find('.sgg-bulk-status').text(t('running', done, total));
    }

    function apply() {
      var plan = state.plan,
        ids = plan.apply.slice(),
        total = ids.length,
        batch = Math.max(1, parseInt(plan.batch, 10) || 20),
        token = '',
        applied = [],
        skipped = [];

      state.busy = true;
      step('run');
      progress(0, total);

      function next() {
        var chunk = ids.splice(0, batch);
        if (!chunk.length) {
          finish();
          return;
        }
        post('bulkSettingsApply', { source_kind: plan.source.kind, source_id: plan.source.id, ids: chunk, token: token })
          .done(function (response) {
            token = response.token;
            applied = applied.concat(response.applied || []);
            skipped = skipped.concat(response.skip || []);
            progress(total - ids.length, total);
            next();
          })
          .fail(function (message) {
            finish(message);
          });
      }

      function finish(error) {
        state.busy = false;
        state.token = token;
        var html = '';
        if (error) {
          html += '<p class="sgg-bulk-error">' + esc(error) + '</p>';
        }
        html += '<p class="sgg-bulk-result-main"><i class="fa fa-check-circle" aria-hidden="true"></i>' + esc(tn('done', applied.length)) + '</p>';
        skipped = skipped.concat(plan.skip);
        if (skipped.length) {
          html += '<details class="sgg-bulk-skipped"><summary>' + esc(t('planSkip', skipped.length)) + '</summary>' + skipList(skipped) + '</details>';
        }
        $root.find('.sgg-bulk-result').html(html);
        $root.find('#sgg-bulk-title').text(t('doneTitle'));
        step('done');
        $root.find('.sgg-bulk-foot [data-bulk="undo"]').prop('hidden', !applied.length || !token);
        $root.find('.sgg-bulk-foot [data-bulk="close"]').text(t('close'));
        if (applied.length && token) {
          showBar(applied.length, plan.source.title, t('justNow'), token);
        }
        $(document).trigger('sgg:galleries-refresh');
      }

      next();
    }

    /* ---------- Undo ---------- */

    function showBar(count, title, date, token) {
      state.token = token;
      $bar.attr('data-token', token).removeClass('is-done is-busy').find('.sgg-bulk-undo-text').text(tn('undoBar', count, title, date));
      $bar.find('[data-bulk]').prop('hidden', false).prop('disabled', false);
      $bar.prop('hidden', false);
    }

    function undo($button) {
      var restored = 0,
        changed = 0;

      if (!state.token || state.busy) {
        return;
      }
      state.busy = true;
      $button.prop('disabled', true);
      $bar.addClass('is-busy');

      function next() {
        post('bulkSettingsUndo', { token: state.token })
          .done(function (response) {
            restored += (response.restored || []).length;
            changed += (response.changed || []).length;
            $bar.find('.sgg-bulk-undo-text').text(t('undoing', response.left));
            if (response.left > 0) {
              next();
            } else {
              finish();
            }
          })
          .fail(function (message) {
            finish(message);
          });
      }

      function finish(error) {
        var text = error ? error : tn('undone', restored) + (changed ? ' ' + tn('undoChanged', changed) : '');
        state.busy = false;
        state.token = '';
        $button.prop('disabled', false);
        $bar.removeClass('is-busy').addClass('is-done').find('[data-bulk]').prop('hidden', true);
        $bar.find('.sgg-bulk-undo-text').text(text);
        $bar.prop('hidden', false);
        if ($root.is(':visible')) {
          $root.find('.sgg-bulk-result').html('<p class="sgg-bulk-result-main"><i class="fa fa-undo" aria-hidden="true"></i>' + esc(text) + '</p>');
          $root.find('.sgg-bulk-foot [data-bulk="undo"]').prop('hidden', true);
        }
        $(document).trigger('sgg:galleries-refresh');
      }

      next();
    }

    /* ---------- Dialog ---------- */

    // The list page turns every input into an iCheck box; the dialog keeps its own radios
    function plainInputs() {
      if ($.fn.iCheck) {
        $root.find('input').iCheck('destroy');
      }
    }

    function open() {
      plainInputs();
      state.lastFocus = document.activeElement;
      state.plan = null;
      $root.find('#sgg-bulk-title').text($open.text().trim());
      $root.find('.sgg-bulk-foot [data-bulk="close"]').each(function () {
        var $b = $(this);
        if (!$b.data('cancelText')) {
          $b.data('cancelText', $b.text());
        }
        $b.text($b.data('cancelText'));
      });
      $root.find('input[name="sgg-bulk-scope"][value="' + (selectedIds().length ? 'selected' : 'all') + '"]').prop('checked', true);
      $plan.empty();
      step('form');
      $root.prop('hidden', false);
      $('body').addClass('sgg-bulk-open');
      $dialog.trigger('focus');
      updateCounts();
      $source.prop('disabled', true);
      post('bulkSettingsSources')
        .done(function (response) {
          state.sources = { galleries: response.galleries || [], presets: response.presets || [] };
          updateCounts();
          fillSources();
          $source.trigger('focus');
        })
        .fail(function (message) {
          $plan.html('<p class="sgg-bulk-error">' + esc(message) + '</p>');
        });
    }

    function close() {
      if (state.busy) {
        return;
      }
      $root.prop('hidden', true);
      $('body').removeClass('sgg-bulk-open');
      if (state.lastFocus && state.lastFocus.focus) {
        state.lastFocus.focus();
      }
    }

    $open.on('click', open);
    $root.on('click', '[data-bulk="close"]', close);
    $root.on('click', '[data-bulk="apply"]', function () {
      if (state.plan && state.plan.apply.length && !state.busy) {
        apply();
      }
    });
    $root.on('click', '[data-bulk="undo"]', function () {
      undo($(this));
    });
    $root.on('change', 'input[name="sgg-bulk-kind"]', function () {
      if (state.sources) {
        fillSources();
      }
    });
    $root.on('change', 'input[name="sgg-bulk-scope"]', refreshPlan);
    $source.on('change', refreshPlan);
    $(document).on('sgg:galleries-selection', function () {
      if (!$root.prop('hidden') && $root.attr('data-current') === 'form') {
        updateCounts();
        refreshPlan();
      }
    });

    // Esc closes, Tab stays inside the dialog
    $root.on('keydown', function (event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      var $items = $dialog.find('button, select, input, summary, [href]').filter(':visible:not(:disabled)'),
        first = $items.get(0),
        last = $items.get($items.length - 1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === $dialog.get(0))) {
        event.preventDefault();
        last && last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first && first.focus();
      }
    });

    $bar.on('click', '[data-bulk="undo"]', function () {
      undo($(this));
    });
    $bar.on('click', '[data-bulk="keep"]', function () {
      var $button = $(this).prop('disabled', true);
      post('bulkSettingsKeep').always(function () {
        $button.prop('disabled', false);
        state.token = '';
        $bar.prop('hidden', true);
      });
    });

    window.addEventListener('beforeunload', function (event) {
      if (state.busy) {
        event.preventDefault();
        event.returnValue = t('leave');
        return t('leave');
      }
    });
  });
})(jQuery);
