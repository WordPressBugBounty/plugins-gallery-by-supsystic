(function ($, undefined) {
  // ---------- Captions and titles are shown as HTML, so it is cleaned first
  // These elements and attributes stay as they are, everything that can run script goes. Any other element leaves its content.
  var SAFE_TAGS = /^(?:a|abbr|acronym|address|area|article|aside|audio|b|bdi|bdo|big|blockquote|br|button|caption|center|cite|code|col|colgroup|data|datalist|dd|del|details|dfn|dialog|dir|div|dl|dt|em|fieldset|figcaption|figure|font|footer|form|h[1-6]|header|hgroup|hr|i|iframe|img|input|ins|kbd|label|legend|li|main|map|mark|marquee|menu|meter|nav|nobr|object|ol|optgroup|option|output|p|picture|pre|progress|q|rp|rt|ruby|s|samp|search|section|select|small|source|span|strike|strong|sub|summary|sup|table|tbody|td|textarea|tfoot|th|thead|time|tr|track|tt|u|ul|var|video|wbr)$/,
    SAFE_SVG = /^(?:svg|g|defs|path|circle|ellipse|line|polyline|polygon|rect|text|tspan|linearGradient|radialGradient|stop|clipPath|symbol|use)$/,
    // Elements that go away with everything inside them
    DROP_TAGS = /^(?:script|style|embed|applet|base|link|meta|template|title|head|noscript|noembed|noframes|frame|frameset|xmp|plaintext)$/,
    SAFE_ATTRIBUTES = /^(?:abbr|accept|accept-charset|accesskey|action|align|allow[a-z]*|alt|aria-[\w-]+|autocomplete|autoplay|background|behavior|bgcolor|border|bordercolor|cellpadding|cellspacing|char|charoff|checked|cite|class|clear|color|cols|colspan|compact|controls|controlslist|coords|crossorigin|data-[\w.:-]+|datetime|decoding|default|dir|direction|disabled|disablepictureinpicture|download|draggable|enctype|face|fetchpriority|for|formaction|formenctype|formmethod|formnovalidate|formtarget|frame|frameborder|headers|height|hidden|high|href|hreflang|hspace|id|inputmode|ismap|itemid|itemprop|itemref|itemscope|itemtype|kind|label|lang|list|loading|longdesc|loop|low|marginheight|marginwidth|max|maxlength|media|method|min|minlength|mozallowfullscreen|multiple|muted|name|noshade|novalidate|nowrap|open|optimum|pattern|placeholder|playsinline|poster|preload|readonly|referrerpolicy|rel|required|rev|reversed|role|rows|rowspan|rules|sandbox|scope|scrollamount|scrolldelay|scrolling|selected|shape|size|sizes|span|spellcheck|src|srclang|srcset|start|step|style|summary|tabindex|target|title|translate|type|usemap|valign|value|vspace|webkit-playsinline|webkitallowfullscreen|width|wrap)$/,
    SAFE_SVG_ATTRIBUTES = /^(?:aria-[\w-]+|class|clip-path|clip-rule|clippathunits|cx|cy|d|data-[\w.:-]+|dominant-baseline|dx|dy|fill|fill-opacity|fill-rule|focusable|font-[a-z]+|fx|fy|gradienttransform|gradientunits|height|href|id|letter-spacing|offset|opacity|points|preserveaspectratio|r|role|rx|ry|spreadmethod|stop-color|stop-opacity|stroke|stroke-[a-z]+|style|tabindex|text-anchor|transform|vector-effect|version|viewbox|width|x|x1|x2|xlink:href|xml:space|xmlns|xmlns:xlink|y|y1|y2)$/,
    // A name on any other element stands in for a property of the page
    NAMED_TAGS = /^(?:a|button|input|map|select|textarea)$/,
    URL_ATTRIBUTES = /^(?:action|background|cite|formaction|href|longdesc|poster|src|srcset|xlink:href)$/,
    MEDIA_TAGS = /^(?:audio|img|input|source|video)$/,
    MEDIA_DATA = /^data:(?:audio|image|video)\/[a-z0-9.+-]+[;,]/i,
    SCRIPT_SCHEME = /^(?:blob|data|feed|filesystem|jar|javascript|livescript|mocha|vbscript|view-source):$/,
    WEB_SCHEME = /^https?:$/,
    URL_SPACES = /[\u0000-\u0020\u007f-\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]+/g;

  // The HTML parsed apart from the page: nothing loads and no handler runs. A template and not a document, whose
  // properties (body, querySelector) an element's name can replace
  function parseApart(html) {
    var template = document.createElement('template');
    template.innerHTML = html;

    return template;
  }

  // The scheme of an address as the browser reads it; "https:" for an address without one
  function urlScheme(url) {
    try {
      return new URL(url, 'https://example.com/').protocol;
    } catch (e) {
      return /^https?:\/\//i.test(url) || !/^[^\/?#]*:/.test(url) ? 'https:' : 'javascript:';
    }
  }

  function isSafeUrl(tag, name, value) {
    var plain = value.replace(URL_SPACES, '');

    if (name === 'srcset') {
      return !/(?:java|vb|live)script:/i.test(plain);
    }
    if (tag === 'iframe') {
      return /^(?:(?:https?:)?\/\/|\.{0,2}\/)/i.test(plain) && WEB_SCHEME.test(urlScheme(value));
    }
    if (name === 'action' || name === 'formaction') {
      return WEB_SCHEME.test(urlScheme(value)) && WEB_SCHEME.test(urlScheme(plain));
    }
    if ((name === 'src' || name === 'poster') && MEDIA_TAGS.test(tag) && MEDIA_DATA.test(plain)) {
      return true;
    }

    return !SCRIPT_SCHEME.test(urlScheme(value)) && !SCRIPT_SCHEME.test(urlScheme(plain));
  }

  function cleanHtml(html) {
    // Properties of the parsed elements are read through the prototypes: a form field named "attributes" or "parentNode"
    // stands in for the property of its form
    var getter = function (proto, name) {
        return Object.getOwnPropertyDescriptor(proto, name).get;
      },
      parentOf = getter(Node.prototype, 'parentNode'),
      firstOf = getter(Node.prototype, 'firstChild'),
      nameOf = getter(Element.prototype, 'localName'),
      namespaceOf = getter(Element.prototype, 'namespaceURI'),
      attributesOf = getter(Element.prototype, 'attributes'),
      remove = function (node) {
        Node.prototype.removeChild.call(parentOf.call(node), node);
      },
      template = parseApart(html),
      walker = document.createTreeWalker(template.content, NodeFilter.SHOW_COMMENT, null),
      comments = [];

    while (walker.nextNode()) {
      comments.push(walker.currentNode);
    }
    comments.forEach(remove);
    Array.prototype.slice.call(template.content.querySelectorAll('*')).forEach(function (el) {
      var tag = nameOf.call(el),
        space = namespaceOf.call(el),
        isHtml = space === 'http://www.w3.org/1999/xhtml',
        parent = parentOf.call(el);

      if (!parent) {
        return;
      }
      if (isHtml ? DROP_TAGS.test(tag) : space !== 'http://www.w3.org/2000/svg' || !SAFE_SVG.test(tag)) {
        remove(el);
        return;
      }
      if (isHtml && !SAFE_TAGS.test(tag)) {
        while (firstOf.call(el)) {
          Node.prototype.insertBefore.call(parent, firstOf.call(el), el);
        }
        remove(el);
        return;
      }
      // The text inside an iframe is never shown and is kept as it is, not as HTML
      while (isHtml && tag === 'iframe' && firstOf.call(el)) {
        remove(firstOf.call(el));
      }
      Array.prototype.slice.call(attributesOf.call(el)).forEach(function (attribute) {
        var name = attribute.name.toLowerCase(),
          value = attribute.value,
          safe = (isHtml ? SAFE_ATTRIBUTES : SAFE_SVG_ATTRIBUTES).test(name);

        if (safe && (name === 'id' || name === 'name')) {
          // Nor a name that stands in for a property of a form or of the page
          safe = (name === 'id' ? tag !== 'object' : NAMED_TAGS.test(tag)) && !(value in Node.prototype) && value !== 'attributes';
        } else if (safe && URL_ATTRIBUTES.test(name)) {
          safe = isHtml ? isSafeUrl(tag, name, value) : value.charAt(0) === '#';
        }
        if (!safe) {
          Element.prototype.removeAttributeNode.call(el, attribute);
        }
      });
    });

    return template.innerHTML;
  }

  /**
   * @param {string} html
   * @return {string} The same HTML without scripts, event handlers and script URLs; as plain text if it can't be cleaned
   */
  function safeHtml(html) {
    html = html === undefined || html === null ? '' : String(html);
    if (html.indexOf('<') === -1) {
      return html;
    }
    try {
      return cleanHtml(html);
    } catch (e) {
      return html.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }
  }

  // The text of an HTML string, without running anything in it
  function htmlText(html) {
    html = html === undefined || html === null ? '' : String(html);
    if (html.indexOf('<') === -1 && html.indexOf('&') === -1) {
      return html;
    }
    try {
      return parseApart(html).content.textContent;
    } catch (e) {
      return html;
    }
  }

  // For the popup scripts (prettyPhoto, Photobox) and PRO
  window.sggSafeHtml = safeHtml;
  window.sggHtmlText = htmlText;

  /**
   * Only the galleries the plugin printed are started, never markup written by hand in a post. Their root has the
   * attribute "sgg-rendered", which WordPress never keeps in the content of users without unfiltered_html, or a key
   * of this request that the server listed in the page (for themes that run wp_kses over the finished output).
   * A page cached before this version has no list and works as before.
   */
  function isPrinted(el) {
    var keys = window.sggGalleryKeys;
    return !keys || el.hasAttribute('sgg-rendered') || keys[el.getAttribute('data-sgg-key')] === 1;
  }

  window.supSocialSharePrintImage = function (img) {
    var printFrame = document.createElement('iframe');
    printFrame.style.display = 'none';
    document.body.appendChild(printFrame);
    var printDocument = printFrame.contentWindow.document;
    img = String(img).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    printDocument.write('<img style="max-width:100%;" src="' + img + '">');
    printDocument.close();
    printFrame.contentWindow.print();
  };

  jQuery('[data-video-source]').attr('rel', 'video');

  var init = false;

  function Gallery(selector, autoInit) {
    autoInit = autoInit || false;
    var $deferred = jQuery.Deferred(),
      self = this;
    this.loadedFonts = [];

    this.$container = $(selector);
    if (window.sggIsMobile) {
      this.$container.attr('data-is-mobile', window.sggIsMobile[0]);
    }
    this.$container.addClass('fitvidsignore');
    this.$elements = this.$container.find('figure.grid-gallery-caption').fadeIn();
    this.initialMargin = this.$elements.first().css('margin-bottom');
    this.$navigation = this.$container.find('nav.grid-gallery-nav');

    this.selectedCategory = '';

    this.galleryContainerId = this.$container.attr('id').replace(/[^a-z0-9]/g, '');

    this.$qsData = null;
    this.$qsDuration = '750';
    this.$qsEnable = false;
    this.areaPosition = this.$container.data('area-position'); // I think we wil need this in future

    this.pagination = {
      currentPage: 1,
      limit: 0,
      total: this.$elements.length,
      pages: 1,
      $wrapper: this.$container.find('.grid-gallery-pagination-wrap'),
    };

    this.loadingText = this.$container.data('show-more-loading-text');

    // Plain words: the popups print them as HTML and inside attributes
    this.popupTranslates = $.extend({}, this.$container.data('popup-i18n-words'));
    $.each(this.popupTranslates, function (key, word) {
      self.popupTranslates[key] = String(word).replace(/</g, '&lt;').replace(/"/g, '&quot;');
    });
    if (this.$container.data('exif-as-popup') == 1) {
      this.popupTitleAttribute = 'data-exif-text';
    } else {
      this.popupTitleAttribute = this.$container.data('popup-image-text');
    }
    this.popupMaxHeight = '90%';
    this.popupMaxWidth = '90%';
    this.popup_opened_image = false;
    this.popupImageDimension = function () {};
    this.resizeColorbox = function () {};

    this.socialSharing = this.$container.data('social-sharing');
    this.socialSharingWrapperClass = 'supsystic-grid-gallery-image-sharing';
    this.socialSharingImageOperators = {
      pinterest: 'media',
    };
    this.socialButtonsUrl = window.location.href.replace(window.location.hash, '');
    this.socialButtonsUrl = this.removePopUpHashFromUrl(this.socialButtonsUrl);
    if (this.socialButtonsUrl.indexOf('#') + 1 == this.socialButtonsUrl.length) {
      this.socialButtonsUrl = this.socialButtonsUrl.substr(0, this.socialButtonsUrl.length - 1);
    }

    this.disablePopupHistory = !!this.$container.data('popup-disable-history');

    if (this.isFluidHeight()) {
      this.$elements.addClass('wookmarked');
    }

    $(document).trigger('GalleryExtend', this);

    if (autoInit) {
      // Interval check for init gallery when container becomes visible.
      // This need to properly load gallery from tabs, accordions or any other hidden containers.
      var visibilityInterval = setInterval(function () {
        if (self.$container.is(':visible') || self.$container.hasClass('hidden-item')) {
          clearInterval(visibilityInterval);
          self.init();
        }
      }, 500);
      self.$container.data('isVisible', visibilityInterval);
    }

    //Add init flag
    this.$container.addClass('initialized');
    return $deferred.resolve();
  }

  Gallery.prototype.isFluidHeight = function () {
    return this.$container.is('.grid-gallery-fluid-height');
  };

  Gallery.prototype.isImageOverlay = function () {
    return this.$container.find('.crop').is('.image-overlay');
  };

  Gallery.prototype.isMouseShadowShow = function () {
    return this.$container.find('.grid-gallery-caption').is('.shadow-show');
  };

  Gallery.prototype.initQuicksand = function () {
    if (this.$container.data('quicksand') == 'enabled' && this.$container.data('caption-builder-icons') !== 1) {
      this.$qsEnable = true;
      this.$qsDuration = this.$container.data('quicksand-duration');
      this.$qsHolder = this.$container.find('.grid-gallery-photos:first');
      this.$qsData = this.$container.find('.grid-gallery-photos > a');
    }
  };

  Gallery.prototype.showCaption = function () {
    var isExifCaption = this.$container.data('exif-as-caption');
    this.$container.find('.grid-gallery-figcaption-wrap').each(function () {
      if ($.trim($(this).html()) === '' && !$(this).find('img').length && $(this).has('.hi-icon').length === 0) {
        $(this).closest('figcaption').remove();
      }
    });

    this.$container.find('.gg-image-caption').each(function () {
      var $this = $(this),
        captionHtmlEntry = '';
      if (isExifCaption == 1) {
        var $objExist = $this.find('object');
        if ($objExist.length) {
          captionHtmlEntry = $this
            .find('object')
            .html()
            .replace(/<a(.*?)>(.*?)<\/a>/gi, "<object type='none'>$&</object>");
        } else {
          captionHtmlEntry = $this.html();
        }
      } else {
        captionHtmlEntry = $this.text().replace(/<a(.*?)>(.*?)<\/a>/gi, "<object type='none'>$&</object>");
      }
      this.innerHTML = safeHtml(captionHtmlEntry);
      $this.find('a').on('click', function (event) {
        event.stopPropagation();
      });
    });

    $(document).on('click', '.sliphover-container object a', function (event) {
      event.stopPropagation();
    });
  };

  Gallery.prototype.initWookmark = function () {
    var self = this,
      horizontalScroll = this.$container.data('horizontal-scroll'),
      isMobile = parseInt($anyGallery.attr('data-is-mobile')),
      width = this.$container.data('width'),
      offset = 0,
      outerOffset = 0,
      spacing,
      windowWidth = $(window).width(),
      isFixedColumn = this.$container.data('gridType') == 3;
    // if responsive mode = 'one by one' and mobile -> run this method
    if (horizontalScroll && horizontalScroll.enabled) {
      if (horizontalScroll.responsiveMode == 1 && isMobile) {
      } else {
        return;
      }
    }
    // not for Mosaic Gallery
    if (this.$container.data('gridType') == 4) {
      return;
    }

    if (this.$container.data('offset')) {
      offset = this.$container.data('offset');
    }

    if (this.$container.data('padding')) {
      outerOffset = parseInt(this.$container.data('padding'));
    }

    if (String(width).indexOf('%') > -1) {
      var imagesPerRow = Math.floor(100 / parseInt(width));

      spacing = offset * (imagesPerRow - 1) + outerOffset * 2;
      width = ((this.$container.width() - spacing) / 100) * parseInt(width);

      $.each(this.$container.find('img'), function () {
        // $(this).width()/.height() here read whatever box the image
        // currently occupies pre-resize, which for an image the browser
        // hasn't finished loading yet collapses to 0 or an unrelated
        // placeholder size rather than the photo's real proportions -
        // getOriginalImageSizes() reads the actual loaded pixels (or the
        // width/height attributes as a reliable fallback) instead, so every
        // tile in the row gets a correctly-proportioned height alongside
        // its shared column width, instead of some multiple of the right
        // answer (or the raw un-scaled attribute value).
        var sizes = self.getOriginalImageSizes(this),
          aspectRatio = sizes.width > 0 && sizes.height > 0 ? sizes.width / sizes.height : $(this).width() / $(this).height();
        $(this).width(width);
        $(this).height(width / aspectRatio);
      });
    }

    if (isFixedColumn) {
      var defaultWidth = parseInt(width),
        defaultHeight = parseInt(this.$container.data('height')),
        koefWidthHeigth = defaultWidth > 0 && defaultHeight > 0 ? defaultHeight / defaultWidth : 1;
    }

    function resizeColumns() {
      var columnsNumber = self.getResponsiveColumnsNumber();

      spacing = offset * (columnsNumber - 1) + outerOffset * 2;
      width = Math.floor(((self.$container.width() - spacing) / 100) * (100 / columnsNumber));

      $.each(self.$elements, function (index, el) {
        var $el = $(el),
          $img = $el.find('img');
        if ($img.length && !$el.hasClass('initialized')) {
          var imageOriginalSize = self.getOriginalImageSizes($img.get(0)),
            elWidth = imageOriginalSize.width,
            elHeight = imageOriginalSize.height,
            aspectRatio = elWidth > 0 && elHeight > 0 ? elWidth / elHeight : 1,
            height = width / aspectRatio;

          if (isFixedColumn && $img.attr('data-gg-remote-image') == 1) {
            height = width * koefWidthHeigth;
          }

          $el.css({
            width: width,
            height: height,
          });
          if (!$img.hasClass('ggLazyImg')) {
            $img.removeClass('ggNotInitImg');
            self.polaroidCaptionCalculate($el);
            if ($el.hasClass('initialized')) {
              setTimeout(function () {
                $el.trigger('refreshWookmark');
              }, 350);
            }
          }
        }
      });
      self.$container.find('.grid-gallery-photos').removeAttr('data-min-height');
      return width;
    }

    if (this.$container.data('columns-number')) {
      self.$container.find('figure:not(.initialized) img').css({
        maxWidth: '100%',
        width: '100%',
        height: 'auto',
      });

      resizeColumns();
    }

    if (this.$container.data('width') !== 'auto' && !this.$qsEnable) {
      this.wookmark = this.$elements
        .filter(':visible')
        .wookmark({
          autoResize: true,
          container: this.$container.find('.grid-gallery-photos'),
          direction: this.areaPosition == 'right' ? 'right' : 'left',
          fillEmptySpace: false,
          flexibleWidth: !this.$container.data('columns-number'),
          itemWidth: width,
          offset: offset,
          align: this.areaPosition,
          outerOffset: outerOffset,
          onLayoutChanged: function () {
            setTimeout(function () {
              self.$container.trigger('wookmark.changed');
            }, 50);
          },
          onResize: function () {
            if ($(window).width() != windowWidth) {
              // Fix touchscreen resize event issue see #544
              windowWidth = $(window).width();

              clearTimeout(self.$container.data('resize.timer'));
              self.$container.data(
                'resize.timer',
                setTimeout(function () {
                  var overflow = self.$container.css('overflow');

                  self.$container.removeData('resize.timer');
                  self.$container.css('overflow', 'hidden');

                  if (self.$container.data('columns-number')) {
                    self.$elements.wookmark({
                      container: self.$container.find('.grid-gallery-photos'),
                      itemWidth: resizeColumns(),
                      offset: offset,
                    });
                  }

                  self.$elements.last().one('transitionend webkitTransitionEnd oTransitionEnd', function () {
                    self.$elements.filter(':visible').trigger('refreshWookmark');
                  });
                  self.$elements.filter(':visible').trigger('refreshWookmark');
                  self.$container.css('overflow', overflow);
                }, 250)
              );
            }
          },
        })
        .css({
          margin: '0',
          transition: 'all 0.4s linear',
        });
    }

    this.$container.find('.grid-gallery-photos').css('text-align', this.$container.data('area-position'));
    var minheight = this.$container.find('.grid-gallery-photos').data('min-height');
    this.$container.find('.grid-gallery-photos').css({
      'min-height': minheight,
    });
    this.$container.filter(':visible').find('.grid-gallery-photos > *').filter(':visible').css({
      float: 'none',
      display: 'inline-block',
      'vertical-align': 'top',
    });
  };

  Gallery.prototype.initControll = function () {
    $(document).on('click', '#cboxRight', function () {
      $.colorbox.prev();
    });
    $(document).on('click', '#cboxLeft', function () {
      $.colorbox.next();
    });
  };

  Gallery.prototype.getPopupDimensions = function (width, height) {
    var width = $(window).width() < width ? '90%' : width;
    var height = $(window).height() < height ? '90%' : height;

    if (width == '90%') {
      width = parseFloat(($(window).width() * parseFloat(width)) / 100);
    }
    if (height == '90%') {
      height = parseFloat(($(window).height() * parseFloat(height)) / 100);
    }

    return {
      width: width,
      height: height,
    };
  };

  /**
   * Get popup title depending on gallery settings
   * @return string title for popup image
   */
  Gallery.prototype.getPopupTitle = function ($element) {
    var title, $img;

    if ($element.hasClass('hi-icon')) {
      $img = $element.closest('.grid-gallery-caption').find('img');
    } else {
      $img = $element.find('img');
    }

    title = $img.attr(this.popupTitleAttribute);

    if (!title) {
      title = $img.attr('title');
    }

    // The popups print it as HTML
    return title ? safeHtml(title) : title;
  };

  Gallery.prototype.initPopup = function () {
    var popupType = (this.popupType = this.$container.data('popup-type')),
      popupMaxWidth = this.popupMaxWidth,
      popupMaxHeight = this.popupMaxHeight,
      sW = this.$container.data('popup-widthsize'),
      sH = this.$container.data('popup-heightsize'),
      popupOverlayTransper = this.$container.data('popup-transparency'),
      popupBackground = this.$container.data('popup-background'),
      slidePlay = this.$container.data('popup-slideshow') === true,
      slidePlayAuto = slidePlay && this.$container.data('popup-slideshow-auto') === true,
      popupHoverStop = slidePlay && this.$container.data('popup-hoverstop') === true,
      slideshowSpeed = this.$container.data('popup-slideshow-speed'),
      popupPlacementType = this.$container.data('popup-placement-type'),
      isLazyLoad = this.$container.data('lazyload-enable') == '1',
      self = this;

    function generateOverlayColor(selector, background, opacity, optype) {
      var style = selector + '{',
        rgb = self.hex2rgb(background);
      opacity = (100 - opacity) / 100;

      if (background) {
        color = 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ', ' + opacity + ')';
        style += 'background-image:none!important; background-color:' + color + '!important;';
      } else {
        if (optype) {
          style += 'opacity:' + opacity + '!important;';
        } else {
          rgb = self.hex2rgb(self.rgb2hex($(selector).css('backgroundColor')));
          color = 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ', ' + opacity + ')';
          style += 'background-image:none!important; background-color:' + color + '!important;';
        }
      }
      style += '}';
      $('<style type="text/css"> ' + style + '</style>').appendTo('head');
    }

    if (!!sW && sW !== 'auto') {
      popupMaxWidth = sW;
    } else {
      sW = '90%';
    }
    if (!!sH && sH !== 'auto') {
      popupMaxHeight = sH;
    } else {
      sH = '90%';
    }

    var getImageDimension = function () {
      return self.getPopupDimensions(sW, sH);
    };

    var getColorboxImageDimension = function () {
      var response = self.getPopupDimensions(sW, sH);
      if ($(self.popup_opened_image).children('figure').attr('data-linked-images') || $(self.popup_opened_image).hasClass('linked-element')) {
        response.width -= 120;
      }
      return response;
    };

    var delayResize = (function () {
      var timer = 0;
      return function (callback, ms) {
        clearTimeout(timer);
        timer = setTimeout(callback, ms);
      };
    })();

    this.resizeColorbox = function () {
      if (self.popup_opened_image === false) return;
      var dimensions = getColorboxImageDimension();
      if (self.popup_opened_image.attr && self.popup_opened_image.attr('rel') == 'video' && dimensions.width >= 0.9 * window.innerWidth) {
        return;
      }

      $(self.popup_opened_image).data('colorbox').maxWidth = dimensions.width;
      $(self.popup_opened_image).data('colorbox').maxHeight = dimensions.height;

      $(document).trigger('beforeResizeColorBoxResponsive', this);
      delayResize(function () {
        $.colorbox.resizeResponsive(self.popup_opened_image);
      }, 500);
    };

    //Responsive popup if width or height > window.width
    popupMaxWidth = $(window).width() < popupMaxWidth ? '90%' : popupMaxWidth;
    popupMaxHeight = $(window).height() < popupMaxHeight ? '90%' : popupMaxHeight;

    this.popupMaxWidth = popupMaxWidth;
    this.popupMaxHeight = popupMaxHeight;
    this.popupImageDimension = getImageDimension;

    if (popupType && popupType !== 'disable') {
      this.$container.parentsUntil('body').each(function () {
        var events = $._data(this, 'events'),
          el = this;

        if (events && events.click) {
          $.each(events.click, function (index, ev) {
            if (ev.selector && self.$container.has($(ev.selector)).length) {
              $(el).off('click', ev.selector);
            }
          });
        }
      });
    }

    // Elementor opens its own lightbox for every link to an image file unless the link has
    // data-elementor-open-lightbox="no". The popup of the gallery already shows the photo, so its links
    // opt out (B015). Set when clicked, so photos added later (load more, pages, categories) and the
    // icon links are covered too. External links (data-type="link") keep the site's choice.
    if (popupType && popupType !== 'disable' && this.$container[0] && !this.$container.data('sggNoElementorLightbox')) {
      this.$container.data('sggNoElementorLightbox', true);
      this.$container[0].addEventListener(
        'click',
        function (event) {
          var link = event.target && event.target.closest ? event.target.closest('a') : null;
          if (link && self.$container[0].contains(link) && link.getAttribute('data-type') !== 'link') {
            link.setAttribute('data-elementor-open-lightbox', 'no');
          }
        },
        true
      );
    }

    var hideLongTooltipTitles = this.$container.data('hide-long-tltp-title');

    //===========|Popup gallery scripts|===========//
    // The new lightbox (Lightbox module, PhotoSwipe 5)
    if (popupType == 'pswp') {
      this.initModernLightbox();
    }

    if (popupType == 'colorbox') {
      var $this = this.$container;
      // simple selector
      var colorBoxItemSelector =
        '.grid-gallery-photos > .gg-colorbox[data-ecommerce-restrict],' +
        '.grid-gallery-photos > .gg-colorbox:visible,' +
        // mosaic selector
        ' .grid-gallery-photos .gg-mosaic-wrapper .gg-colorbox,' +
        // icon selector
        ' .hi-icon.gg-colorbox[data-ecommerce-restrict],' +
        ' .hi-icon.gg-colorbox:visible';
      // for popup "Display only first image"
      if ($this.hasClass('one-photo') || $this.hasClass('hidden-item')) {
        colorBoxItemSelector = '.grid-gallery-photos > .gg-colorbox, .hi-icon.gg-colorbox';
      }

      if (this.initColorbox) {
        this.$container.find(colorBoxItemSelector).colorbox.remove('#' + this.$container.attr('id'));
      } else {
        if (hideLongTooltipTitles == 0) {
          var $colorboxtooltip = $('<div id="sggCboxTooltip">');
          $(document).on(
            {
              mouseenter: function () {
                $colorboxtooltip.addClass('active');
              },
              mouseleave: function () {
                setTimeout(function () {
                  $colorboxtooltip.removeClass('active');
                }, 400);
              },
            },
            '#colorbox.' + $this.data('popup-theme') + ' #cboxTitle'
          );

          $(document).one('cbox_complete', function (event) {
            if (!$('#sggCboxTooltip').length) {
              $('#cboxWrapper').append($colorboxtooltip);
            }
          });

          $(document).on('cbox_complete', function (event) {
            $colorboxtooltip.html($('#cboxTitle').html());
            if ($('#colorbox').width() < 300) {
              $('#colorbox').filter('.theme_1').find('#cboxSlideshow').css('bottom', '30px');
            }
          });
        }
      }

      this.initColorbox = true;
      var colorBoxConfig = {
        fadeOut: this.$container.data('popup-fadeOut'),
        fixed: true,
        maxHeight: getImageDimension().height,
        maxWidth: getImageDimension().width,
        photo: true,
        scalePhotos: true,
        scrolling: false,
        returnFocus: false,
        trapFocus: false,
        slideshow: slidePlay && this.$container.data('popup-slideshow-speed'),
        slideshowAuto: slidePlayAuto,
        slideshowSpeed: slideshowSpeed,
        rel: this.$container.attr('id'),
        slideshowStart: self.popupTranslates.start_slideshow,
        slideshowStop: self.popupTranslates.stop_slideshow,
        current: self.popupTranslates.image + ' {current} ' + self.popupTranslates.of + ' {total}',
        previous: self.popupTranslates.previous,
        next: self.popupTranslates.next,
        close: self.popupTranslates.close,
        isDisableRightClick: this.$container.attr('data-disable-right-click') == 'true',
        title: function () {
          return self.getPopupTitle($(this));
        },
        speed: 350,
        transition: 'elastic',
        onComplete: function (e) {
          self.changePopUpHash($(e.el).attr('id') || $(e.el).attr('data-id'));
          self.addSocialShareToPopUp($(e.el), $('#cboxContent'), 'popup');
          self.$container.find('.grid-gallery-photos > .gg-colorbox, .hi-icon.gg-colorbox').colorbox.resize();
          $('#cboxLoadedContent').append("<div id='cboxRight'></div><div id='cboxLeft'></div>");
          window.setTimeout(function () {
            if (window.colorboxEcommerceRestrict) {
              window.colorboxEcommerceRestrict($(e.el));
            }
          }, 0);
        },
        onLoad: function (e) {
          if (self.popup_opened_image == e.el) return;
          self.popup_opened_image = e.el;
          var dimensions = getColorboxImageDimension();
          $(self.popup_opened_image).data('colorbox').maxWidth = dimensions.width;
          $(self.popup_opened_image).data('colorbox').maxHeight = dimensions.height;
        },
        onOpen: function (e) {
          //Enable/Disable stop slideshow on mouse hover
          if (popupHoverStop) {
            var timeoutId = 0;
            $('#cboxContent').hover(
              function () {
                clearTimeout(timeoutId);
                $('.cboxSlideshow_on #cboxSlideshow').click();
              },
              function () {
                if (slidePlayAuto) {
                  clearTimeout(timeoutId);
                  timeoutId = setTimeout(function () {
                    $('.cboxSlideshow_off #cboxSlideshow').click();
                  }, slideshowSpeed);
                }
              }
            );
          }
        },
        onClosed: function () {
          self.popup_opened_image = false;
          $('#colorbox').removeClass('gg-cbox-ecommerce-open');
          $('#cboxEcommerceRestrict').remove();
          $('#ggEcommerceAccessOverlay').hide();
          $(window).off('resize.ggEcommerceColorboxPanel');
          self.clearPopUpHash();
        },
      };

      if (popupPlacementType == 1 || popupPlacementType == 2) {
        colorBoxConfig['maxWidth'] = '100%';
        colorBoxConfig['imgPlaceType'] = popupPlacementType;
      }
      this.$container.find(colorBoxItemSelector).off('click').colorbox(colorBoxConfig);

      $(window).resize(function () {
        self.resizeColorbox();
      });

      $('#cboxOverlay')
        .removeClass()
        .addClass($this.data('popup-theme') + '-overlay');
      $('#colorbox').removeClass().addClass($this.data('popup-theme'));

      generateOverlayColor('#cboxOverlay', popupBackground, popupOverlayTransper, true);
    }

    if (popupType == 'pretty-photo') {
      // simple selector
      var prettyPhotoTheme = this.$container.data('popup-theme'),
        isPrettyPhotoTheme6 = prettyPhotoTheme == 'theme_6',
        prettyPhotoThemeClass = isPrettyPhotoTheme6 ? 'light_square sgg-theme-6' : 'light_square',
        prettyPhotoItemSelector =
        '.grid-gallery-photos > a[data-rel^="prettyPhoto"][data-ecommerce-restrict],' +
        '.grid-gallery-photos > a[data-rel^="prettyPhoto"]:visible,' +
        ' .grid-gallery-photos .gg-mosaic-wrapper a[data-rel^="prettyPhoto"],' + // mosaic selector
        ' .grid-gallery-photos .hi-icon-wrap > a[data-rel^="prettyPhoto"][data-ecommerce-restrict],' +
        ' .grid-gallery-photos .hi-icon-wrap > a[data-rel^="prettyPhoto"]:visible'; // icon selector
      if (isPrettyPhotoTheme6) {
        prettyPhotoItemSelector =
          '.grid-gallery-photos > a[data-rel^="prettyPhoto"],' +
          ' .grid-gallery-photos .gg-mosaic-wrapper a[data-rel^="prettyPhoto"],' +
          ' .grid-gallery-photos .hi-icon-wrap > a[data-rel^="prettyPhoto"]';
      }
      // for popup "Display only first image"
      if (this.$container.hasClass('one-photo') || this.$container.hasClass('hidden-item')) {
        prettyPhotoItemSelector =
          '.grid-gallery-photos > a[data-rel^="prettyPhoto"],' +
          ' .grid-gallery-photos .gg-mosaic-wrapper a[data-rel^="prettyPhoto"],' + // mosaic selector
          ' .grid-gallery-photos .hi-icon-wrap > a[data-rel^="prettyPhoto"]'; // icon selector
      }

      if (!this.$prettyPhoto) {
        if (hideLongTooltipTitles == 0) {
          var $prettyPhotoTooltip = $('<div id="sggPrettyPhototooltip">');
          $(document).on(
            {
              mouseenter: function () {
                $prettyPhotoTooltip.addClass('active');
              },
              mouseleave: function () {
                setTimeout(function () {
                  $prettyPhotoTooltip.removeClass('active');
                }, 400);
              },
            },
            '.pp_content_container .pp_description'
          );
        }

        if (this.$container.attr('data-show-buttonlink-in-popup') == 1 && window.prettyPhotoDetailLink) {
          this.loadButtonsFontFamily(this.$container.attr('data-buttonlink-font'), null);
        }

        this.$prettyPhoto = this.$container
          .find(prettyPhotoItemSelector)
          .off('click')
          .ggPrettyPhoto({
            hook: 'data-rel',
            theme: prettyPhotoThemeClass,
            allow_resize: true,
            allow_expand: true,
            deeplinking: false,
            slideshow: slidePlay && this.$container.data('popup-slideshow-speed'),
            autoplay_slideshow: slidePlayAuto,
            social_tools: '',
            default_width: popupMaxWidth,
            default_height: popupMaxHeight,
            getImageDimensions: getImageDimension,
            is_lazy_load: isLazyLoad,
            ppTranslates: self.popupTranslates,
            isDisableRightClick: this.$container.attr('data-disable-right-click') == 'true',
            isShowRotateBtn: this.$container.attr('data-show-rotate-btn-in-popup') == 1,
            isShowAttributes: this.$container.attr('data-show-attributes-in-popup') == 1,
            isShowEcommerceRestrict: true,
            attributesPosition: this.$container.attr('data-attributes-position'),
            attributesWidth: this.$container.attr('data-attributes-width') || 200,
            isShowButtonLink: this.$container.attr('data-show-buttonlink-in-popup') == 1,
            buttonLinkStyle: this.$container.attr('data-buttonlink-style'),
            isShowLinkBtn: this.$container.attr('data-show-link-btn-in-popup') == 1,
            isShowHovThumbnail: this.$container.attr('data-show-thumb-hov-in-popup') == 1,
            galleryId: this.$container.attr('data-gg-id'),
            getTitle: function () {},
            setImageTitleForPrepare: function ($element) {
              var imgTile = self.getPopupTitle($element);
              return imgTile;
            },
            popup_border_type: this.$container.attr('data-popup-border-type'),
            popup_border_color: this.$container.attr('data-popup-border-color'),
            popup_border_width: this.$container.attr('data-popup-border-width'),
            popup_border_enable: this.$container.attr('data-popup-border-enable') == 'on',
            changepicturecallback: function (element) {
              self.changePopUpHash(element.attr('id') || element.attr('data-id'));
              self.popup_opened_image = element;
              $('.pp_description').html(self.getPopupTitle(element)).show();
              //add social share buttons if enabled
              self.addSocialShareToPopUp(element, $('.pp_hoverContainer'), 'popup');
              if (!slidePlay) {
                $('.pp_play').hide();
              }
              // change detail link url
              if (self.$container.attr('data-show-link-btn-in-popup') == 1 && window.prettyPhotoDetailLink) {
                window.prettyPhotoDetailLink(element);
              }
              if (self.$container.attr('data-show-attributes-in-popup') == 1 && window.prettyPhotoAttributes) {
                window.prettyPhotoAttributes(element, self.$container);
              }
              if (window.prettyPhotoEcommerceRestrict) {
                window.prettyPhotoEcommerceRestrict(element);
              }

              //Enable/Disable stop slideshow on mouse hover
              if (popupHoverStop) {
                $('.pp_hoverContainer').hover(
                  function () {
                    $('.pp_nav .pp_pause').click();
                  },
                  function () {
                    if (slidePlayAuto) {
                      $('.pp_nav .pp_play').click();
                    }
                  }
                );
              }
              var $_desc = $('.pp_description'),
                desc_height = parseInt($_desc.height()),
                desc_line_height = parseInt($_desc.css('font-size'));
              if (desc_line_height < desc_height) {
                $('.pp_content').height($('.pp_fade').outerHeight(true) + $('.pp_details').outerHeight(true));
              }

              if (hideLongTooltipTitles == 0) {
                if (!$('#sggPrettyPhototooltip').length) {
                  $('.pp_content_container .pp_content').append($prettyPhotoTooltip);
                }
                $prettyPhotoTooltip.html($('.pp_content_container .pp_description').html());
              }
            },
            callback: function () {
              self.popup_opened_image = false;
              self.clearPopUpHash();
            },
          });
        $(window).resize(function () {
          if (!self.popup_opened_image || !self.$prettyPhoto) return;
          //if(self.$prettyPhoto[0].closest('div') != self.popup_opened_image[0].closest('div')) return;
          self.$prettyPhoto.open(self.popup_opened_image);
        });
      } else {
        this.$prettyPhoto.refresh(this.$container.find(prettyPhotoItemSelector));
      }

      generateOverlayColor('.pp_overlay', popupBackground, popupOverlayTransper, true);
    }

    if (popupType == 'photobox') {
      var photoBoxItemSelector = 'a.pbox:visible',
        photoBoxConfig = null;
      // for popup "Display only first image"
      if (this.$container.hasClass('one-photo') || this.$container.hasClass('hidden-item') || this.$container.data('gridType') == '4') {
        photoBoxItemSelector = 'a.pbox';
      }

      if (this.initPhotobox) {
        this.$container.find('.grid-gallery-photos').photobox('destroy');
      }
      this.initPhotobox = true;
      photoBoxConfig = {
        autoplay: slidePlayAuto,
        isDisableRightClick: this.$container.attr('data-disable-right-click') == 'true',
        thumb: function (link) {
          if (self.$container.data('caption-buider') == '1' && self.$container.data('caption-builder-icons') == 1) {
            return link.closest('.grid-gallery-caption').find('img')[0];
          } else if (self.$container.data('icons')) {
            return link.closest('.grid-gallery-caption').find('img')[0];
          }
          return null;
        },
        getTitle: function (el) {
          var nameTitle = self.getPopupTitle($(el));
          return nameTitle;
        },
        beforeShow: function (element) {
          self.changePopUpHash($(element).attr('id') || $(element).attr('data-id'));
          self.addSocialShareToPopUp($(element), $('#pbCaption'), 'photobox', true);
        },
        afterClose: function () {
          self.clearPopUpHash();
        },
      };
      if (isLazyLoad) {
        photoBoxConfig['thumbAttr'] = 'data-gg-real-image-href';
      }

      this.$container.find('.grid-gallery-photos').off('click').photobox(photoBoxItemSelector, photoBoxConfig);

      //Hide autoplay button when slideshow = false
      if (!this.$container.data('popup-slideshow')) {
        $('#pbAutoplayBtn').hide();
      }

      //Enable/Disable stop slideshow on mouse hover
      if (popupHoverStop) {
        $('.pbWrapper img').hover(
          function () {
            $('#pbOverlay .playing').click();
          },
          function () {
            if (slidePlayAuto) {
              $('#pbOverlay .play').click();
            }
          }
        );
      }

      generateOverlayColor('#pbOverlay', popupBackground, popupOverlayTransper);
    }
    //===========|Popup gallery scripts|===========//
  };

  /**
   * The new lightbox: the links of the gallery that are on the page now (a category filter or the pages of the
   * gallery hide the others), all of them when the gallery shows only its first image or is a mosaic.
   */
  Gallery.prototype.initModernLightbox = function () {
    var self = this,
      config = this.$container.data('sgg-lightbox') || {};

    // The figure of a link: inside it (the link around the photo) or around it (an icon over the photo)
    function figureOf(link) {
      var $link = $(link),
        $figure = $link.find('figure').first();
      return ($figure.length ? $figure : $link.closest('figure')).get(0) || link;
    }

    // One link a photo: with icons a photo can have several (popup, video, a link that opens the popup), and the
    // lightbox showed it once for each. Whether a photo is on the page is asked of its figure, not of an icon that is
    // only drawn on hover.
    function linksNow() {
      // Every photo when the gallery shows only its first one (one-photo) or is a mosaic that holds some back. A
      // hidden-item elsewhere is a photo a category, a search or the pages filtered out: it stays out of the lightbox.
      var all = self.$container.hasClass('one-photo') || self.$container.data('gridType') == '4',
        seen = [];
      return self.$container
        .find('a.gg-pswp')
        .get()
        .filter(function (link) {
          var figure = figureOf(link);
          if (seen.indexOf(figure) !== -1 || (!all && !$(figure).is(':visible'))) {
            return false;
          }
          seen.push(figure);
          return true;
        });
    }

    function itemOf(link) {
      var $link = $(link),
        $figure = $link.is('figure') ? $link : $link.find('figure').first(),
        image,
        size,
        href = $link.attr('href') || '';
      if (!$figure.length) {
        $figure = $link.closest('figure');
      }
      image = $figure.find('img').get(0);
      size = String($figure.attr('data-gg-full') || '').split('x');
      if (href.indexOf('data:') === 0 && $link.attr('data-gg-real-image-href')) {
        href = $link.attr('data-gg-real-image-href');
      }
      var item = {
        src: href,
        width: parseInt(size[0], 10) || (image && image.naturalWidth) || 1600,
        height: parseInt(size[1], 10) || (image && image.naturalHeight) || 1067,
        msrc: image ? image.currentSrc || image.src : '',
        element: image || link,
        thumbCropped: true,
        alt: image ? image.alt : '',
        title: $.trim(htmlText(self.getPopupTitle($link) || '')),
        link: window.location.href.split('#')[0] + '#' + ($link.attr('id') || ''),
      };
      if ($link.attr('rel') === 'video' && window.SggLightbox) {
        item.html = window.SggLightbox.videoHtml(href);
        delete item.src;
      }
      return item;
    }

    this.$container.off('click.sggLightbox').on('click.sggLightbox', 'a.gg-pswp', function (event) {
      if (!window.SggLightbox || $(this).is('[data-ecommerce-restrict]')) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      var links = linksNow(),
        figure = figureOf(this),
        index = 0;
      $.each(links, function (i, link) {
        if (figureOf(link) === figure) {
          index = i;
        }
      });
      self.popupIsOpened = true;
      window.SggLightbox.open(links.map(itemOf), index, config, {
        onChange: function (current) {
          var $current = $(links[current]);
          self.changePopUpHash($current.attr('id') || $current.attr('data-id'));
        },
        onClose: function () {
          self.popupIsOpened = false;
          self.clearPopUpHash();
        },
      });
    });
  };

  Gallery.prototype.preventImages = function () {
    var popupType = this.$container.data('popup-type');

    if (popupType == 'disable') {
      this.$container.find('a.gg-link').off('click');
      this.$container.find('a.gg-link:not([data-type=link])').addClass('disabled');
      this.$container.on('click', 'a.gg-link', function (event) {
        if ($(this).data('type') !== 'link') {
          event.preventDefault();
          event.stopPropagation();
        }
      });
    }
  };

  Gallery.prototype.getResponsiveColumnsNumber = function () {
    var columnsData = this.$container.data('responsive-colums'),
      settings = [],
      columnsNumber = parseInt(this.$container.data('columns-number'));

    for (var key in columnsData) {
      settings.push(columnsData[key]);
    }

    settings.sort(function (a, b) {
      a.width = Number(a.width);
      b.width = Number(b.width);
      if (a.width > b.width) {
        return 1;
      } else if (a.width < b.width) {
        return -1;
      } else {
        return 0;
      }
    });

    for (var i = 0, len = settings.length, windowWidth = $(window).width(), minBreakpoint = 0; i < len; i++) {
      if (windowWidth > minBreakpoint && windowWidth <= settings[i].width) {
        columnsNumber = Number(settings[i].columns);
        break;
      }
      minBreakpoint = settings[i].width;
    }

    return columnsNumber;
  };

  Gallery.prototype.initRowsMode = function () {
    var columnsNumber = parseInt(this.$container.data('columns-number'));

    if (this.$container.data('horizontal-scroll')) {
      return;
    }

    if (typeof this.$container.data('responsive-colums') == 'object') {
      columnsNumber = this.getResponsiveColumnsNumber();
    }

    if (columnsNumber) {
      var containerWidth = parseInt(this.$container.width()),
        spacing = parseInt(this.$container.data('offset')),
        scaleHeight = parseInt(this.$container.data('width')) / parseInt(this.$container.data('height')),
        elementWidth = null,
        elementHeight = null;

      elementWidth = Math.floor((this.$container.width() - (columnsNumber - 1) * spacing) / columnsNumber);
      elementHeight = Math.floor(elementWidth / scaleHeight);

      this.$elements.each(function () {
        var $this = $(this);
        if (!$this.find('.post-feed-crop').length) {
          $this.css('width', elementWidth);
          if (!isNaN(elementHeight)) {
            $this.css('height', elementHeight);
          } else {
            $this.css('height', 'auto');
          }
        } else {
          $this.find('figcaption').css('width', elementWidth);
        }
      });

      this.$elements.find('.crop').css({
        width: 'auto',
        height: 'auto',
      });
    }
  };

  Gallery.prototype.setImagesHeight = function () {
    var $images = this.$container.find('img');

    if ($images != undefined && $images.length > 0) {
      $images.each(function () {
        var $image = $(this),
          $wrapper = $image.parent();

        // Lazy-load reveal effects animate height from zero. Keep the crop's
        // calculated height until the image reaches its final display size.
        if ($image.is(':animated')) {
          return;
        }

        if ($image.height() < $wrapper.height()) {
          $wrapper.css('height', $image.height());
        }
      });
    }
  };

  Gallery.prototype.setOverlayTransparency = function () {
    this.$elements.find('figcaption, [class*="caption-with-icons"]').each(function () {
      var $caption = $(this),
        alpha = (10 - parseInt($caption.data('alpha'), 10)) / 10,
        rgb = $caption.css('background-color'),
        rgba = rgb.replace(')', ', ' + alpha + ')').replace('rgb', 'rgba');

      $caption.css('background', rgba);
    });
  };

  Gallery.prototype.setIconsPosition = function () {
    var self = this;
    this.$elements.each(function () {
      var $element = $(this),
        isCaptionBuilderUsed = self.$container.data('caption-buider'),
        // polaroid centers its icon wrap with flexbox now (see the
        // [data-grid-gallery-type='polaroid'] .hi-icon-wrap rules in
        // grid-gallery.galleries.effects.css) instead of this manual
        // per-icon margin math - applying both would push icons off-center.
        isPolaroid = $element.data('grid-gallery-type') == 'polaroid',
        $wrapper = $element.find('div.hi-icon-wrap'),
        $icons = $element.find('a.hi-icon'),
        marginX = $wrapper.data('margin'),
        iconCount = $icons.length;

      if (!iconCount) {
        return;
      }

      // Measured once, before any icon gets a margin - a photo can show more
      // than one icon at a time (e.g. an external link icon alongside the
      // popup icon), and for polaroid specifically figcaption is in normal
      // flow (position: relative, not absolute), so its own height feeds
      // straight into the card's height:auto. Re-reading $element.height()
      // inside the loop below (as this used to) means each icon "centers"
      // itself against a parent the PREVIOUS icon's own margin just made
      // taller, snowballing into runaway growth with 2+ icons - which is
      // what was making some cards (and everything positioned after them,
      // via the masonry packing) taller than their siblings.
      //
      // The icon wrap lives inside <figcaption>, so it should center against
      // figcaption's OWN height, not $element's. For every type but polaroid
      // figcaption is an absolutely-positioned overlay the size of the photo,
      // so this is normally the same number as $element.height() - no change
      // there. For polaroid, figcaption is a separate, much shorter strip
      // below the photo (normal flow, not an overlay), so using the whole
      // card's height instead (as this used to) way overshoots the strip's
      // actual height and pushes icons toward its bottom edge/off it entirely.
      // A figure sits display:none until Wookmark (or, for a paginated
      // gallery, page navigation) reveals it - $figcaption.height() and
      // $icons.first().height() both read 0 for a hidden subtree, which
      // baked a wrong, height-independent margin-top into every icon on
      // every not-yet-shown page as soon as this ran once at gallery init.
      // That inline value then never got recomputed once the page was
      // actually navigated to, permanently overriding the CSS 33.33% rule
      // with the wrong number. Skipping margin-top here for a still-hidden
      // figure leaves that CSS rule in charge - it centers correctly on its
      // own once the figure is visible - for exactly the single-icon case
      // this was silently breaking; showCurrentPage() also now re-runs this
      // function after revealing a new page, which additionally restores
      // the multi-icon stacking math this skip leaves out in the meantime.
      var $figcaption = $element.find('figcaption'),
        isHidden = $element.is(':hidden'),
        elementHeight = $figcaption.length ? $figcaption.height() : $element.height(),
        iconHeight = $icons.first().height(),
        groupHeight = iconCount * iconHeight,
        startMarginTop = Math.abs(elementHeight / 2 - groupHeight / 2 - 10);

      $icons.each(function (index) {
        var $icon = $(this),
          marginData = {};

        if (marginX && !isCaptionBuilderUsed && !isPolaroid) {
          marginData['margin-left'] = marginX;
          marginData['margin-right'] = marginX;
        }
        if (elementHeight && !isCaptionBuilderUsed && !isPolaroid && !isHidden) {
          marginData['margin-top'] = startMarginTop + index * iconHeight;
        }
        $icon.css(marginData);
      });
    });
  };

  Gallery.prototype.initCategories = function () {
    var $defaultElement = this.$navigation.find('a[data-tag="__all__"]'),
      $elements = this.$navigation.find('a'),
      $defaultBackground = $elements.first().css('background-color');

    function shadeColor(color, percent) {
      var f = parseInt(color.slice(1), 16),
        t = percent < 0 ? 0 : 255,
        p = percent < 0 ? percent * -1 : percent,
        R = f >> 16,
        G = (f >> 8) & 0x00ff,
        B = f & 0x0000ff;
      return '#' + (0x1000000 + (Math.round((t - R) * p) + R) * 0x10000 + (Math.round((t - G) * p) + G) * 0x100 + (Math.round((t - B) * p) + B)).toString(16).slice(1);
    }

    bg = shadeColor('#' + this.rgb2hex($elements.first().css('borderTopColor')), 0.3);

    this.$navigation.find('a').on(
      'click',
      $.proxy(function (event) {
        event.preventDefault();

        var $category = $(event.currentTarget),
          requested = String($category.data('tag')),
          _defaultTag = '__all__',
          currentGallery = this.$navigation.parent().attr('id');

        $elements.css('background-color', $defaultBackground);
        $category.css('background-color', bg);

        if (requested == _defaultTag) {
          this.$elements
            .each(function () {
              if ($(this).parent().attr('rel')) {
                $(this)
                  .parent()
                  .attr('rel', 'prettyPhoto[' + currentGallery + ']');
              }
            })
            .fadeIn();

          this.correctMargin();
          this.initWookmark();

          if (!this.isFluidHeight() && this.$qsEnable) {
            this.callQuicksand(this.$qsHolder, this.$qsData, this.$qsDuration);
          }
          return false;
        }

        if (!this.isFluidHeight() && this.$qsEnable) {
          var $filteredData = this.$qsData.filter(function () {
            var tags = $(this).children().data('tags');
            if (typeof tags !== 'undefined') {
              tags = tags.split('|');
            }
            return $.inArray(requested, tags) > -1;
          });
          this.callQuicksand(this.$qsHolder, $filteredData, this.$qsDuration);
        } else {
          $hidden = $();
          $visible = $();
          this.$elements.each(function () {
            var $element = $(this),
              tags = $element.data('tags');

            if (typeof tags != 'string') {
              tags = String(tags);
            }

            if (tags != undefined) {
              tags = tags.split('|');
            }
            if ($.inArray(requested, tags) > -1) {
              if ($element.parent().attr('rel')) {
                $element.parent().attr('rel', 'prettyPhoto[' + currentGallery + '-' + requested + ']');
              }
              $visible.push(this);
            } else {
              $hidden.push(this);
            }
          });

          $.when($hidden.fadeOut()).done(
            $.proxy(function () {
              $visible.fadeIn().css({ height: '' });
              this.correctMargin();
              this.initWookmark();
            }, this)
          );
        }
      }, this)
    );

    var firstTag = $elements.first().data('tag');
    this.$container.find('a[data-tag="' + firstTag + '"]').trigger('click');
  };

  Gallery.prototype.callQuicksand = function ($holder, $filteredData, duration) {
    self = this;

    $filteredData.find('figure.grid-gallery-caption').css('margin', this.initialMargin).parent().css('clear', 'none');

    $holder.quicksand(
      $filteredData,
      {
        duration: Number(duration),
        easing: 'swing',
        attribute: 'href',
      },
      function () {
        $holder
          .css({
            width: 'auto',
            height: 'auto',
          })
          .append('<div class="grid-gallery-clearfix"></div>');
        self.initPopup();
        self.correctMargin();
        if (self.$container.data('lazyload-enable') == '1') {
          // images area removed and filled new images
          self.initLazyLoad();
        }
      }
    );
  };

  Gallery.prototype.hidePopupCaptions = function () {
    //never show alternative text for popup theme 6 on top of popup
    $('<style type="text/css">.ppt{ display:none!important; }</style>').appendTo('head');
    if (this.$container.data('popup-captions') == 'hide') {
      $('<style type="text/css">#cboxTitle, #cboxCurrent, .pbCaptionText, .ppt, .pp_description { display:none!important; }</style>').appendTo('head');
    }
  };

  Gallery.prototype.hidePaginationControls = function () {
    return false;
  };

  Gallery.prototype.setImageOverlay = function () {
    if (this.isImageOverlay()) {
      this.$container.find('.grid-gallery-caption').each(function () {
        var image = $(this).find('img');
        var crop = $(this).find('.image-overlay');
        image.css('opacity', '0.2');
        crop.css('background-color', '#424242');
        $(this).on('mouseenter', function () {
          image.css('opacity', '1.0');
          crop.css('background-color', 'inherit');
        });
        $(this).on('mouseleave', function () {
          image.css('opacity', '0.2');
          crop.css('background-color', '#424242');
        });
      });
    }
  };

  Gallery.prototype.setMouseShadow = function () {
    var shadow = null,
      $selector = null,
      $captions = this.$container.find('.grid-gallery-caption'),
      self = this,
      showOver = function (event) {
        if (event.type === 'mouseenter') {
          $(this).css('box-shadow', self.mouseOverBoxShadow);
        } else {
          $(this).css('box-shadow', 'none');
        }
      },
      hideOver = function (event) {
        if (event.type === 'mouseenter') {
          $(this).css('box-shadow', 'none');
        } else {
          $(this).css('box-shadow', self.mouseOverBoxShadow);
        }
      };
    // only first Init elem has correct value
    if (!self.mouseOverBoxShadow) {
      self.mouseOverBoxShadow = $captions.filter(':first').css('box-shadow');
    }

    if ($captions.is('.shadow-show')) {
      $captions.css('box-shadow', 'none');
      // 'hover' is not a real DOM event - jQuery only ever treated it as an
      // alias when passed to .bind()/.on(), and that alias was removed in
      // jQuery 1.9. With the 3.7.1 bundled here it just registers a listener
      // for an event that never fires, so showOver/hideOver never ran.
      $captions.off('mouseenter.mouseShadow mouseleave.mouseShadow').on('mouseenter.mouseShadow mouseleave.mouseShadow', showOver);
    } else if ($captions.is('.shadow-hide')) {
      $captions.off('mouseenter.mouseShadow mouseleave.mouseShadow').on('mouseenter.mouseShadow mouseleave.mouseShadow', hideOver);
    }
  };

  Gallery.prototype.initPagination = function () {
    var perPage = parseInt(this.$container.find('.grid-gallery-photos').data('per-page'), 10),
      buffer = [],
      page = 1,
      offset = 0;
    self = this;

    if (isNaN(perPage)) {
      this.$elements.fadeIn();
      return false;
    }

    if (this.$container.data('gridType') == 4 && this.$container.data('show-mosaic-all-img') != 1) {
      this.$elements.fadeIn();
      this.pagination.wrapper.hide();
      return false;
    }

    var showCurrentPage = function (gallery) {
      gallery.$elements.removeClass('current-page').hide(350);

      $.each(buffer[gallery.pagination.currentPage], function () {
        $(this)
          .addClass('current-page')
          .css({ height: gallery.$container.data('height'), width: gallery.$container.data('width') })
          .show(function () {
            gallery.setIconsPosition();
            self.correctMargin();
          });
      });
      /*
             if (!gallery.isFluidHeight()) {
             $('.current-page .crop').css('height', function () {
             var height = null;
             $('.crop img').each(function () {
             if($(this).height() && !height) {
             height = $(this).height();
             }
             });
             return height;
             });
             }
             */
    };

    this.pagination.limit = perPage;

    this.$elements
      .each(
        $.proxy(function (index, el) {
          var currentIndex = index + 1;

          if (currentIndex - offset <= this.pagination.limit) {
            if (!$.isArray(buffer[page])) {
              buffer[page] = [];
            }

            buffer[page].push(el);
          } else {
            offset += this.pagination.limit;
            page += 1;

            buffer[page] = [el];
          }
        }, this)
      )
      .hide();

    this.pagination.pages = Math.ceil(this.pagination.total / this.pagination.limit);

    var element = this.pagination.$wrapper.find('a.grid-gallery-page[data-page="1"]');
    element.css('font-size', '19pt');

    this.pagination.$wrapper.find('a.grid-gallery-page').on(
      'click',
      $.proxy(function (e) {
        e.preventDefault();

        var element = $(e.currentTarget);
        var galery = Gallery.prototype;
        this.pagination.$wrapper.find('a.grid-gallery-page').each(function () {
          $(this).css('font-size', 'inherit');
        });
        galery.selectedCategory = element.data('page');
        element.css('font-size', '19pt');

        var $anchor = $(e.currentTarget),
          requestedPage = $anchor.data('page');

        this.pagination.currentPage = requestedPage;

        showCurrentPage(this);

        return false;
      }, this)
    );

    showCurrentPage(this);
  };

  Gallery.prototype.hex = function (x) {
    return isNaN(x) ? '00' : hexDigits[(x - (x % 16)) / 16] + hexDigits[x % 16];
  };

  Gallery.prototype.rgb2hex = function (rgb) {
    if (rgb) {
      rgb = rgb.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(0\.\d+))?\)$/);
      function hex(x) {
        return ('0' + parseInt(x).toString(16)).slice(-2);
      }
      return hex(rgb[1]) + hex(rgb[2]) + hex(rgb[3]);
    }
  };

  Gallery.prototype.hex2rgb = function (hex) {
    var shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
    hex = hex.replace(shorthandRegex, function (m, r, g, b) {
      return r + r + g + g + b + b;
    });

    var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result
      ? {
          r: parseInt(result[1], 16),
          g: parseInt(result[2], 16),
          b: parseInt(result[3], 16),
        }
      : null;
  };

  Gallery.prototype.importFontFamily = function (familyName) {
    var styleId = 'sggFontFamilyStyle',
      $style = $('#' + styleId);
    if (!$style.length) {
      $style = $('<style/>', { id: styleId });
      $('head').append($style);
    }
    familyName = familyName.replace(/\s+/g, '+').replace(/"/g, '');

    var obj = document.getElementById(styleId),
      sheet = obj.sheet || obj.styleSheet;
    if (this.loadedFonts.indexOf(familyName) === -1) {
      if (sheet.insertRule) {
        sheet.insertRule('@import url("//fonts.googleapis.com/css?family=' + familyName + '"); ', 0);
      } else if (sheet.addImport) {
        sheet.addImport('//fonts.googleapis.com/css?family=' + familyName);
      }
      this.loadedFonts.push(familyName);
    }
  };

  Gallery.prototype.loadFontFamily = function () {
    font = this.$container.data('caption-font-family');
    if (typeof font !== 'undefined') {
      if (window && window.sggStandartFontsList && $.inArray(font.replace(/\"/g, ''), window.sggStandartFontsList) != -1) {
        return false;
      }
      if (font && font !== 'Default') {
        this.importFontFamily(font);
      }
    } else {
      return false;
    }
  };

  Gallery.prototype.initCaptionCalculations = function () {
    var self = this;

    this.$container.find('.grid-gallery-caption').each(function () {
      wrap = $(this).find('div.grid-gallery-figcaption-wrap');
      figcaption = $(this).find('figcaption');

      wrap.css({
        display: 'table-cell',
        'text-align': figcaption.css('text-align'),
      });

      wrap.wrap(
        $('<div>', {
          css: {
            display: 'table',
            height: '100%',
            width: '100%',
          },
        })
      );
    });
  };

  Gallery.prototype.checkDirection = function ($element, e) {
    var w = $element.width(),
      h = $element.height(),
      x = (e.pageX - $element.offset().left - w / 2) * (w > h ? h / w : 1),
      y = (e.pageY - $element.offset().top - h / 2) * (h > w ? w / h : 1);

    return Math.round((Math.atan2(y, x) * (180 / Math.PI) + 180) / 90 + 3) % 4;
  };

  Gallery.prototype.generateOverlayCaptionColor = function (overlayColor, alpha) {
    if (typeof overlayColor == 'string') {
      overlayColor = overlayColor.split(')');

      if (overlayColor.length > 0) {
        overlayColor = overlayColor[0].split('(');

        if (overlayColor.length > 1) {
          var chanels = overlayColor[1].split(',');

          if (chanels.length == 4) {
            // it is already rgba (fix for IE)
            overlayColor[0] = overlayColor[0].replace('a', '');
            chanels.splice(-1, 1);
            overlayColor[1] = chanels.join(',');
          }
          return overlayColor[0] + 'a(' + overlayColor[1] + ', ' + (1 - alpha / 10) + ')';
        }
      }
    }
    return overlayColor;
  };

  Gallery.prototype.initCaptionEffects = function () {
    var self = this,
      allwaysShowCaptionOnMobile = this.$container.data('caption-mobile'),
      disableCaptionOnMobile = this.$container.data('caption-disabled-on-mobile'),
      isMobile = !!parseInt(this.$container.data('is-mobile'));

    if (isMobile && navigator && navigator.userAgent && navigator.userAgent.indexOf('Safari') > -1) {
      var $3dCubeCaptions = this.$container.find('.grid-gallery-caption[data-grid-gallery-type="3d-cube"]');
      $3dCubeCaptions.attr('data-grid-gallery-type', 'revolving-door-bottom');
      $3dCubeCaptions.data('grid-gallery-type', 'revolving-door-bottom');
    }

    $.each(this.$elements, function (index, el) {
      var $el = $(el),
        overlayColor = $el.find('figcaption').css('backgroundColor'),
        alpha = parseInt($el.find('figcaption').data('alpha'));

      if (isMobile && allwaysShowCaptionOnMobile) {
        $el.attr('data-grid-gallery-type', 'none');
      }

      if ($el.data('grid-gallery-type') == 'cube') {
        $el.on('mouseenter mouseleave', function (e) {
          var $figcaption = $(this).find('figcaption'),
            direction = self.checkDirection($(this), e),
            classHelper = null;

          switch (direction) {
            case 0:
              classHelper = 'cube-' + (e.type == 'mouseenter' ? 'in' : 'out') + '-top';
              break;
            case 1:
              classHelper = 'cube-' + (e.type == 'mouseenter' ? 'in' : 'out') + '-right';
              break;
            case 2:
              classHelper = 'cube-' + (e.type == 'mouseenter' ? 'in' : 'out') + '-bottom';
              break;
            case 3:
              classHelper = 'cube-' + (e.type == 'mouseenter' ? 'in' : 'out') + '-left';
              break;
          }

          $figcaption.removeClass().addClass(classHelper);
        });
      }

      if ($el.data('grid-gallery-type') == 'direction-aware') {
        var color = $el.find('figcaption').css('color'),
          isCaptionBuilderUsed = self.$container.data('caption-buider'),
          classStr = '',
          addAttr = '',
          align = $el.find('figcaption').css('text-align'),
          fontStyle = ('font-family:' + self.$container.data('caption-font-family') + '; font-size:' + self.$container.data('caption-text-size')).replace(/["<>]/g, '');

        if (isCaptionBuilderUsed == 1) {
          $el.attr('data-caption', '<div style="padding:0px; height: ' + $el.height() + 'px; ' + fontStyle + '">' + ($el.find('figcaption').html() || '') + '</div>');
        } else {
          var $ggImgCaption = $el.find('.gg-image-caption');
          if ($ggImgCaption.hasClass('ggRtlClass')) {
            classStr = 'ggRtlClass';
            addAttr = 'dir="rtl"';
          }
          $el.attr('data-caption', '<div class="' + classStr + '" ' + addAttr + ' style="padding:20px;' + fontStyle + ';">' + ($ggImgCaption.html() || '') + '</div>');
        }

        $el.sliphover({
          target: $el,
          backgroundColor: self.generateOverlayCaptionColor(overlayColor, alpha),
          fontColor: color,
          textAlign: align,
          caption: 'data-caption',
        });
      }

      if ($el.data('grid-gallery-type') == '3d-cube') {
        if (!$el.find('.box-3d-cube-scene').length) {
          var cubeWidth = $el.width(),
            cubeHeight = $el.height();
          // $el.addClass('box-3d-cube-scene');
          $el.children('div').addClass('front').addClass('face');
          $el.children('figcaption').addClass('back').addClass('face');
          $el.html('<div class="box-3d-cube-scene"><div class="box-3d-cube">' + $el.html() + '</div></div>');
          // $el.html("<div class='box-3d-cube-scene'><div class='box-3d-cube'><div class='front face'><img src='http://placehold.it/"+cubeWidth+"x"+cubeHeight+"/' alt=''></div><div class='back face'><div>This is back</div></div></div></div>");
          self.changeImageHeightFor3dCubeEffect($el, cubeWidth, cubeHeight);
        }
      }

      if ($el.data('grid-gallery-type') == 'polaroid') {
        self.polaroidCaptionCalculate($el);
      } else {
        var topRow = $el.find('.gg-caption-row.top'),
          centerRow = $el.find('.gg-caption-row.center');
        if (centerRow.length == 1 && topRow.length == 1) {
          centerRow.css({ top: topRow.height(), transform: 'initial' });
        }
      }
    });

    $(document).on('click', '.sliphover-container', function (event) {
      event.preventDefault();
      $(this).data('relatedElement').get(0).click();
    });

    if (isMobile && !disableCaptionOnMobile) {
      this.$container.find('.grid-gallery-caption').each(function () {
        var caption = this,
          $caption = $(caption),
          hammer = new Hammer_gg(this),
          captionIsMobile = self.$container.attr('data-caption-mobile'),
          preventClick = false;

        $caption.on('click', function (event) {
          if (preventClick) {
            event.preventDefault();
            event.stopPropagation();
          }
        });

        hammer.on('tap panstart', function (event) {
          if (event.type === 'panstart') {
            self.$container.find('.grid-gallery-caption').removeClass('hovered');
          }

          if (event.type === 'tap') {
            preventClick = false;
            if (!$caption.hasClass('hovered')) {
              self.$container.find('.grid-gallery-caption').not(caption).removeClass('hovered');
              $(caption).addClass('hovered');
              if (captionIsMobile == 'false') {
                preventClick = true;
              }
            }
          }
        });
      });
    }

    if (isMobile && disableCaptionOnMobile) {
      this.$container.find('.grid-gallery-caption figcaption').hide();
    }
  };

  Gallery.prototype.polaroidCaptionCalculate = function ($el) {
    if ($el.data('grid-gallery-type') != 'polaroid' || $(this).find('.post-feed-crop').length || $el.hasClass('initialized')) return;
    var $img = $el.find('img');

    if ($img.hasClass('ggLazyImg') || $img.hasClass('ggNotInitImg')) return;
    if ($el.closest('.gg-mw-row').hasClass('sggDisplNone')) return;
    // A figure that is not shown (another page, a category that is filtered out) measures as zero, and the caption
    // would be placed off its strip for good: wait until the figure is shown (pages and categories call this again)
    if (!$el[0].getClientRects().length) return;

    $el.addClass('initialized');
    $img.finish();
    var width = $el.width(),
      gridType = this.$container.data('gridType'),
      frameWidth = parseInt(this.$container.data('polaroid-frame-width'), 10) || 20,
      captionHeight = this.$container.data('polaroid-caption-height'),
      clearHeight = captionHeight ? parseInt(captionHeight.toString().match(/\d.?\d*.?\d*/)[0]) : 0,
      // When icons are enabled, the user's chosen caption background color
      // ends up on the sibling .caption-with-icons div (see helpers.twig's
      // figcaption_after block), not on <figcaption> itself, which is left
      // transparent in that case. Reading it off <figcaption> unconditionally
      // makes overlayColor resolve to transparent black, and
      // generateOverlayCaptionColor() below then stamps a fresh opaque-ish
      // alpha onto that black RGB, making the whole polaroid frame look
      // solid black regardless of the real configured color.
      $colorSource = $el.find('.caption-with-icons').length ? $el.find('.caption-with-icons') : $el.find('figcaption'),
      overlayColor = $colorSource.css('backgroundColor'),
      alpha = parseInt($colorSource.data('alpha')),
      $figcaption = $el.find('figcaption'),
      scaleRatio = $img.width() / $img.height();

    // Neither color source has a real background in every combination of
    // settings (e.g. icons enabled, this photo has no caption text and
    // "Hide image title" is on, so .caption-with-icons never even renders) -
    // overlayColor then comes back fully transparent ("rgba(0, 0, 0, 0)"),
    // and generateOverlayCaptionColor() below only replaces the alpha
    // channel, so transparent black becomes solid-looking black instead of
    // falling through to any sensible color.
    if (/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0\s*\)/.test(overlayColor) || overlayColor === 'transparent') {
      overlayColor = '#ededed';
    }

    if (gridType == 2) {
      var imageHeight = $img.height() - frameWidth * 2,
        imageWidth = imageHeight * scaleRatio;
    } else {
      var imageWidth = $img.width() - frameWidth * 2,
        imageHeight = imageWidth / scaleRatio;
    }
    var figcaptionHeight = !isNaN(clearHeight) && clearHeight != 0 ? (captionHeight.toString().indexOf('%') > 0 ? (imageHeight * clearHeight) / 100 : clearHeight) : 0,
      figureFullHeight = imageHeight + frameWidth * 2 + figcaptionHeight;

    $img.css({
      width: imageWidth + 'px',
      height: imageHeight + 'px',
      margin: frameWidth + 'px auto 0',
    });
    $el.find('.gg-caption-table').css('height', '1px');

    $el.find('.crop').css({
      height: imageHeight + frameWidth + 'px',
    });
    if (gridType == 0) {
      $el.find('.crop').css('overflow', 'visible');
    } else if (gridType == 2) {
      $el.css({
        height: figureFullHeight + 'px',
        width: imageWidth + frameWidth * 2 + 'px',
      });
    } else if (gridType == 3) {
      $el.css({
        height: figureFullHeight + 'px',
      });
    }

    $el.css({
      background: overlayColor,
    });
    $el.css({
      width: $el.width(),
      background: this.generateOverlayCaptionColor(overlayColor, alpha),
    });

    $figcaption.css({
      background: 'none',
      transition: 'none',
    });
    if (figcaptionHeight) {
      figcaptionHeight += 'px';
      $figcaption.css('height', figcaptionHeight);
      $el.find('.gg-caption-row').css({ 'max-height': figcaptionHeight ? figcaptionHeight : '100%', height: 'auto' });
      $el.find('.gg-caption-cell').css('height', '100%');
      if (gridType == 3) {
        $figcaption.css('margin-top', frameWidth + 'px');
      }
    } else {
      $figcaption.css('padding', frameWidth + 'px');
    }

    if ($figcaption.find('.grid-gallery-figcaption-wrap').text().length === 0) {
      $figcaption.find('.grid-gallery-figcaption-wrap').append('<span></span>');
    }

    // Icons sit on the photo itself for polaroid (see the [data-grid-gallery-
    // type='polaroid'] .hi-icon-wrap rules in grid-gallery.galleries.effects.css
    // for the hover-fade/centering) rather than in the always-visible caption
    // strip. Positioned against .grid-gallery-figcaption-wrap - its actual
    // CSS containing block (nearest position:relative ancestor - NOT
    // <figcaption>, which is one level further out) - measured via
    // getBoundingClientRect since that div collapses to 0 height once icons
    // are pulled out of flow here, so there's no reliable CSS-only anchor
    // (e.g. bottom:100%) to size/position against.
    var $iconWrap = $el.find('.hi-icon-wrap'),
      $iconWrapParent = $el.find('.grid-gallery-figcaption-wrap');
    if ($iconWrap.length && $iconWrapParent.length) {
      var imgRect = $img[0].getBoundingClientRect(),
        parentRect = $iconWrapParent[0].getBoundingClientRect();
      $iconWrap.css({
        top: imgRect.top - parentRect.top + 'px',
        height: imgRect.height + 'px',
      });
    }

    // .caption-with-icons (the fallback title/caption text shown alongside
    // icons - see helpers.twig's figcaption_after block) has a hardcoded
    // height:35% (of the whole figure) in grid-gallery.galleries.frontend.css,
    // !important. For every other effect type figcaption IS the whole
    // figure, so that's a reasonable caption-strip proportion - but for
    // polaroid the figure is photo + a separate, much shorter figcaption
    // strip below it, so 35% of the *combined* height overshoots the real
    // strip and rides up onto the photo. First cut just matched
    // <figcaption>'s own height, but that's a fixed number unrelated to
    // this text's actual padding+line-height - too short for its own
    // content overflowed past the box (with overflow:visible) instead of
    // sliding fully into view. height:auto - fit to content - and read its
    // OWN resulting natural height back for the hidden-state offset instead.
    var $captionWithIcons = $el.find('.caption-with-icons');
    if ($captionWithIcons.length) {
      $captionWithIcons[0].style.setProperty('height', 'auto', 'important');
      var chHeight = $captionWithIcons.outerHeight(),
        chAlwaysShow = this.$container.data('polaroid-always-show-caption') == true;
      if (chAlwaysShow) {
        // Pinned resting position should sit centered on the actual
        // <figcaption> strip, not flush against the whole figure's bottom
        // edge (bottom:0) - the two only coincide when this box's own
        // (content-fit) height happens to match the strip's, which isn't
        // guaranteed. Centering here uses top (not bottom), computed from
        // <figcaption>'s own real position, since .caption-with-icons'
        // containing block is the whole figure, not <figcaption> itself.
        var figcaptionRect = $figcaption[0].getBoundingClientRect(),
          figureRect = $el[0].getBoundingClientRect(),
          figcaptionCenterY = figcaptionRect.top + figcaptionRect.height / 2,
          cwiTop = figcaptionCenterY - chHeight / 2 - figureRect.top;
        $captionWithIcons[0].style.setProperty('top', cwiTop + 'px', 'important');
        $captionWithIcons[0].style.setProperty('bottom', 'auto', 'important');
      } else {
        // Hidden until hover: tucked exactly one (content-fit) height below
        // the figure, sliding up via the existing transform:translateY(-100%)
        // on hover (relative to this element's own height, so it still lands
        // correctly regardless of what that height actually is).
        $captionWithIcons[0].style.setProperty('bottom', -chHeight + 'px', 'important');
      }
    }

    if (this.$container.data('polaroid-animation')) {
      $el.addClass('polaroid-animation');
    }

    if (this.$container.data('polaroid-scattering')) {
      $el.css({
        transform: 'rotate(' + (-3 + Math.random() * (10 - 3)) + 'deg)',
      });
      $el.addClass('polaroid-scattering');
    }
    var slimScroll = $el.closest('div.slimScrollDiv');
    if (slimScroll.length) {
      var scrollHeight = figureFullHeight + 20 + 'px';
      slimScroll.css('height', scrollHeight);
      slimScroll.find('.grid-gallery-photos').css('height', scrollHeight);
    }
  };

  Gallery.prototype.changeImageHeightFor3dCubeEffect = function ($figure, cubeWidth, cubeHeight) {
    // check params
    if (!$figure) {
      return;
    }
    // call this function from PRO script
    if (!$figure.length) {
      if ('figure' in $figure && 'width' in $figure && 'height' in $figure) {
        cubeWidth = $figure.width;
        cubeHeight = $figure.height;
        $figure = $figure.figure;
      } else {
        return;
      }
    }

    if (!cubeWidth) {
      cubeWidth = $figure.width();
    }
    if (!cubeHeight) {
      cubeHeight = $figure.height();
    }

    var perspective = Math.max(cubeHeight, cubeWidth) * 2 + 'px',
      transformOrigin = '50% 50% -' + Math.round(cubeHeight / 2) + 'px';

    $figure.find('.box-3d-cube-scene').css({
      perspective: perspective,
      '-webkit-perspective': perspective,
    });
    $figure.find('.box-3d-cube').css({
      'transform-origin': transformOrigin,
      '-ms-transform-origin': transformOrigin,
      '-webkit-transform-origin': transformOrigin,
    });
    $figure.find('.box-3d-cube, .box-3d-cube .face').css({
      width: cubeWidth + 'px',
      height: cubeHeight + 'px',
    });
  };

  Gallery.prototype.correctMargin = function () {
    if (this.$container.data('area-position') == 'right') {
      return;
    }
    if (this.$container.data('gridType') == 4) {
      return;
    }
    // if responsive mode = 'one by one' and mobile -> run this method
    var horizontalScroll = this.$container.data('horizontal-scroll'),
      isMobile = parseInt($anyGallery.attr('data-is-mobile'));
    if (horizontalScroll && horizontalScroll.responsiveMode == 1 && isMobile) {
    } else {
      return;
    }
    if (!this.isFluidHeight()) {
      if (this.$qsEnable) {
        this.$elements = this.$container.find('figure.grid-gallery-caption');
      }

      var prevElement = null,
        totalElements = this.$elements.filter(':visible').length,
        rowWidth = 0,
        maxRowWidth = this.$container.width(),
        initialMargin = this.initialMargin;

      this.$elements.css('margin', this.initialMargin);
      this.$elements.parent().css('clear', 'none');

      this.$elements.filter(':visible').each(function (index) {
        if (rowWidth + $(this).outerWidth() > maxRowWidth) {
          $(prevElement).css('margin-right', 0);
          $(this).css('margin-right', this.initialMargin);
          $(this).parent().css('clear', 'left');
          rowWidth = $(this).outerWidth() + parseInt(initialMargin);
        } else if (rowWidth + $(this).outerWidth() == maxRowWidth) {
          $(this).css('margin-right', 0);
          rowWidth = 0;
        } else {
          rowWidth += $(this).outerWidth() + parseInt(initialMargin);
        }

        if (index == totalElements - 1) {
          $(this).css('margin-right', 0);
        }

        prevElement = this;
      });
    }
  };

  Gallery.prototype.hideTitleTooltip = function () {
    if (this.$container.data('hide-tooltip') == true) {
      title = '';
      this.$container
        .find('a, img, div:not(.grid-gallery-photos)')
        .on('mouseenter', function () {
          title = $(this).attr('title');
          $(this).attr({ title: ' ' });
        })
        .mouseout(function () {
          $(this).attr({ title: title });
        });
    }
  };

  Gallery.prototype.correctFullscreen = function () {
    var windowWidth = $(window).width();
    this.$elements.each(function () {
      var coef = parseInt(windowWidth / $(this).width()),
        resultWidth = Math.round(windowWidth / coef);
      $(this).width(resultWidth);
    });
  };

  Gallery.prototype.correctFullScreenWidthGallery = function () {
    var windowWidth = $(window).width(),
      $parentContainer = this.$container.parent(),
      containerOffset = $parentContainer.offset(),
      containerOffsetLeft = containerOffset.left + parseFloat($parentContainer.css('padding-left'));

    this.$container.find('.grid-gallery-photos').css({
      width: windowWidth,
    });

    var cssDirection = this.$container.css('direction');

    if ('ltr' == cssDirection) {
      this.$container.css({
        width: windowWidth,
        left: '-' + containerOffsetLeft + 'px',
        //'max-width': '100%'
      });
      this.$container.find('.grid-gallery-nav').css('width', windowWidth + 'px');
    } else {
      this.$container
        .css({
          width: windowWidth, //, 'max-width': '100%'
        })
        .offset(function (i, coords) {
          return { top: coords.top, left: 0 };
        });
    }
  };

  Gallery.prototype.getOriginalImageSizes = function (img) {
    var tempImage = new Image(),
      width,
      height,
      $img = img ? $(img) : $(),
      attrWidth = parseFloat($img.attr('data-gg-original-width') || $img.attr('width')),
      attrHeight = parseFloat($img.attr('data-gg-original-height') || $img.attr('height'));

    if ('naturalWidth' in tempImage && 'naturalHeight' in tempImage) {
      width = img ? img.naturalWidth : 0;
      height = img ? img.naturalHeight : 0;
    } else if (img) {
      tempImage.src = img.src;
      width = tempImage.width;
      height = tempImage.height;
    }

    if ((!width || isNaN(width)) && attrWidth > 0) {
      width = attrWidth;
    }

    if ((!height || isNaN(height)) && attrHeight > 0) {
      height = attrHeight;
    }

    return {
      width: width,
      height: height,
    };
  };

  Gallery.prototype.initHorizontalMode = function () {
    var horizontalScroll = this.$container.data('horizontal-scroll'),
      height = this.$container.data('height'),
      width = this.$container.data('width'),
      offset = this.$container.data('offset'),
      isMobile = parseInt($anyGallery.attr('data-is-mobile')),
      mouseWheelStep = 100,
      touchStep = 100,
      responsiveMode = 0,
      tmpValue = 0,
      self = this;

    if (this.$container.data('gridType') == 4) {
      return;
    }
    if (!horizontalScroll) {
      return;
    }
    if (horizontalScroll) {
      // if responsive mode = 'one by one' and mobile -> need to disable "responsive mode"
      if (horizontalScroll.responsiveMode == 1 && isMobile) {
        return;
      }
      if (horizontalScroll.mouseWheelStep) {
        tmpValue = parseInt(horizontalScroll.mouseWheelStep);
        if (!isNaN(tmpValue)) {
          mouseWheelStep = tmpValue;
        }
      }
      if (horizontalScroll.touchStep) {
        tmpValue = parseInt(horizontalScroll.touchStep);
        if (!isNaN(tmpValue)) {
          touchStep = tmpValue;
        }
      }
    }

    //Calculate max-height and margin
    if (!height) {
      var elementsHeight = this.$container
          .find('.grid-gallery-caption>a')
          .map(function () {
            return $(this).height();
          })
          .get(),
        height = Math.max.apply(null, elementsHeight);
    } else {
      if (offset && offset > 0) {
        height = height + offset * 2;
      }
    }

    if (width === 'auto') {
      this.$elements.each(function (index, el) {
        var $figure = $(el),
          $image = $figure.find('img');
        sizes = self.getOriginalImageSizes($image.get(0));
        $image.css('max-width', 'none');
        if (!$image.hasClass('ggLazyImg')) $figure.width(Math.floor((height / sizes.height) * sizes.width));
      });
    }

    //Fixed IE9 scroll bug
    var isIE9OrBelow = function () {
      return /MSIE\s/.test(navigator.userAgent) && parseFloat(navigator.appVersion.split('MSIE')[1]) < 10;
    };

    if (isIE9OrBelow()) {
      this.$container.find('.grid-gallery-photos > *').css('display', 'table-cell');
    } else {
      this.$container.find('.grid-gallery-photos > *').css('display', 'inline-block');
    }

    this.$container.find('.grid-gallery-photos > *').css({
      margin: 0,
      padding: 0,
      float: 'none',
      animate: true,
      'vertical-align': 'middle',
      clear: 'right',
      //'margin-right': '-5px',
      border: 'none',
      'max-width': 'none',
    });

    this.$container.find('.grid-gallery-photos').css({
      'font-size': 0,
    });

    this.$container.find('.grid-gallery-photos .grid-gallery-caption').css({
      float: 'none',
      'margin-left': 0,
    });

    // https://github.com/lanre-ade/jQuery-slimScroll
    height = height + 7; //This is scrollbar height;
    var slimScroll = this.$container.find('.grid-gallery-photos').slimScroll({
      height: height,
      width: 'auto',
      railVisible: true,
      alwaysVisible: true,
      allowPageScroll: true,
      axis: 'x',
      animate: true,
      color: horizontalScroll.color || '#000',
      opacity: (100 - horizontalScroll.transparency) * 0.01,
      wheelStep: mouseWheelStep,
      touchScrollStep: touchStep,
      isMobile: isMobile,
      ggSlimscrollHandler: function () {
        self.lazyLoadTriggerHandler();
      },
    });

    // Load more height fix
    if (slimScroll.height() < height) {
      slimScroll.height(height);
      slimScroll.parent().height(height);
    }
  };

  Gallery.prototype.initHorizontalGalleryType = function () {
    if (this.$container.data('height') && String(this.$container.data('height')).indexOf('%') > -1) {
      var height = this.$elements.first().height();
      this.$elements.find('img').css({
        'max-height': height,
        'min-height': height,
      });
    }
    var self = this;
    setTimeout(function () {
      self.resizeHorizontalElements();
    }, 50);
  };

  Gallery.prototype.hidePreloader = function () {
    var preloadEnab = this.$container.attr('data-preloader'),
      preloader = this.$container.find('.gallery-loading'),
      galleryPhotos = this.$container.find('.grid-gallery-photos');

    preloader.hide();
    if (preloadEnab !== '' && preloadEnab === 'true') {
      setTimeout(function () {
        galleryPhotos.show().fadeTo('slow', 1, function () {
          galleryPhotos.css('opacity', '1');
        });
      }, 0);
    } else {
      galleryPhotos.show().fadeTo('fast', 1, function () {
        galleryPhotos.css('opacity', '1');
      });
    }
  };

  Gallery.prototype.showGalleryParts = function () {
    this.$container.children('.hidden-item').removeClass('hidden-item');
  };

  Gallery.prototype.$getImagesFigureContainer = function () {
    return this.$container.find('figure.grid-gallery-caption');
  };

  Gallery.prototype.initSocialSharing = function () {
    if (!this.socialSharing || !this.socialSharing.enabled) {
      return;
    }
    var newUrl = encodeURIComponent(window.location.href);
    var newTitle = encodeURIComponent(document.title);
    jQuery('.supSocialIcon').each(function () {
      var $this = $(this);
      var origUrl = $this.attr('originalurl');
      var newUrl2 = origUrl.replace('{url}', newUrl);
      newUrl2 = newUrl2.replace('{title}', newTitle);
      newUrl2 = newUrl2.replace('{description}', newTitle);
      $this.attr('href', newUrl2);
    });
    this.initGallerySocialSharing();
    this.initImageSocialSharing();
  };
  Gallery.prototype.initGallerySocialSharing = function () {
    var gallerySharing = this.socialSharing.gallerySharing;
    if (!parseInt(gallerySharing.enabled)) {
      return;
    }
    if (gallerySharing.position == 'top' || gallerySharing.position == 'all') {
      this.$container.find('.gallery-sharing-top').fadeIn();
    }
    if (gallerySharing.position == 'bottom' || gallerySharing.position == 'all') {
      this.$container.find('.gallery-sharing-bottom').fadeIn();
    }
  };
  Gallery.prototype.initImageSocialSharing = function () {
    var imageSharing = this.socialSharing.imageSharing;
    if (!parseInt(imageSharing.enabled)) {
      return;
    }
    var btns = this.$container.find('.gallery-sharing-image').clone();

    var $images = this.$getImagesFigureContainer(),
      iconsEnabled = this.$container.data('icons');
    $images.each(function () {
      var $this = $(this),
        $el;
      var imgLink = jQuery($this).parent().attr('href');
      btns.find('.supSocialIcon').each(function () {
        var $thisBtn = $(this);
        if ($thisBtn.hasClass('supSocialIconprint')) {
          $thisBtn.attr('onClick', 'supSocialSharePrintImage(' + JSON.stringify(String(imgLink)) + ')');
        }
      });

      if (!iconsEnabled) {
        $el = $this.parent();
      } else {
        $el = $this.find('a.hi-icon');
      }
      $this.append(btns.html());
    });
  };
  Gallery.prototype.addSocialShareToPopUp = function ($element, $wrapper, addClass, fixed) {
    if (!this.socialSharing.enabled || !parseInt(this.socialSharing.popupSharing.enabled)) {
      return;
    }
    var btns = this.$container.find('.gallery-sharing-popup').clone();
    var newUrl = encodeURIComponent($element.get(0).baseURI);
    var imgLink = $element.get(0).href;
    var newTitle = jQuery($element.get(0)).attr('title');
    btns.find('.supSocialIcon').each(function () {
      var $this = $(this);
      if ($this.hasClass('supSocialIconprint')) {
        $this.attr('onClick', 'supSocialSharePrintImage(' + JSON.stringify(String(imgLink)) + ')');
      }
      $this.attr('title', newTitle);
      var origUrl = $this.attr('originalurl');
      var newUrl2 = origUrl.replace('{url}', newUrl);
      newUrl2 = newUrl2.replace('{title}', newTitle);
      newUrl2 = newUrl2.replace('{description}', newTitle);
      $this.attr('href', newUrl2);
    });
    $wrapper.find('.supSocialIconsWrapper').remove();
    $wrapper.append(btns.html());
  };

  // Gallery.prototype.initEvent = function($elements){
  //     $elements.find('.supsystic-social-sharing a.social-sharing-button').on('click',function (e) {
  // if( !e ) e = window.event;
  // e.preventDefault();
  // e.stopPropagation();
  // e.stopImmediatePropagation();
  // $(document).trigger('ssSocialClick', this);
  // if (e.currentTarget.href.slice(-1) !== '#') {
  //     window.open(e.currentTarget.href, 'mw' + e.timeStamp, 'left=20,top=20,width=500,height=500,toolbar=1,resizable=0');
  // }

  // var button = $(this)
  // ,   figureWrapper = button.closest('.grid-gallery')
  // ,   socialHtmlWrapper = figureWrapper.find('#social-share-html')
  // // ,   socialHtmlWrapper = figureWrapper.find('.supsystic-social-sharing')
  // ,   popupWrapper = socialHtmlWrapper.find('.supsystic-social-sharing-popup');

  // if(button.hasClass('trigger-popup')){
  // 	if(socialHtmlWrapper.css('display') === 'none'){
  //         socialHtmlWrapper.find('a').css('display', 'none');
  //         socialHtmlWrapper.css('display','block');
  //         popupWrapper.css('display','block');
  //     }else{
  //         socialHtmlWrapper.css('display','none');
  //         popupWrapper.css('display','none');
  //     }
  // }
  // if(button.closest('#pp_full_res').length){
  //     var buttonOverlayWrapper = button.closest('#pp_full_res')
  //     ,   buttonPopupWrapper = buttonOverlayWrapper.find('.supsystic-social-sharing-popup');
  //     if(buttonPopupWrapper.css('display') === 'none'){
  //         buttonPopupWrapper.css('display','block');
  //     }else{
  //         buttonPopupWrapper.css('display','none');
  //     }
  // }
  // $(document).on('click', function (e) {
  //     if( !e ) e = window.event;
  //     if (!$(e.target).is(".supsystic-social-sharing-popup")) {
  //         socialHtmlWrapper.css('display','none');
  //         popupWrapper.css('display','none');
  //         socialHtmlWrapper.find('a').css('display', 'block');
  //     }
  // });
  //     });
  // };

  // Gallery.prototype.getSocialButtons = function(wrapper_class, url, img_id, img_src, title, noCounter) {
  //     title = title || '';

  // 	var html = this.$container.find('#social-share-html').html();

  //     if (html !== undefined && html.length){
  //         html = html.replace(/{url}/g, url).replace(/{title}/g, title);
  //         if(noCounter) {
  //             // cut counter div
  //             html = html.replace(/<div class="counter-wrap.*?>.*?<\/div>/g, '');
  //         }
  //     }

  //     return $('<div>', {
  //         class: wrapper_class,
  //         'data-img-thumbnail': img_src,
  //         'data-img-id': img_id,
  //         'data-img-title': title,
  //     }).html(html);
  // };

  // Gallery.prototype.getSocialButtonsByImage = function(wrapper_class, $element, popup) {

  //     var $img = $element.find('img'),
  //         imgSrc = $element.attr('href'),
  //         title = $element.attr('title'),
  //         $captionContainer = $element.find('.gg-image-caption'),
  //         url = location.href,
  // 		imageId = null;

  // 	if($element.attr('data-type') == 'link' || $element.attr('data-video-source') == 'youtube') {
  // 		if($img.length) {
  // 			if($img.attr('data-gg-real-image-href')) {
  // 				imgSrc = $img.attr('data-gg-real-image-href');
  // 			} else {
  // 				imgSrc = $img.attr('src');
  // 			}
  // 		}
  // 	}

  // 	if($element && $element.attr('id') && $element.attr('id').split('-').pop()) {
  // 		imageId = $element.attr('id').split('-').pop();
  // 	}

  //     if ($captionContainer.length) {
  //         var caption = $.trim(
  //             $captionContainer.clone().html($captionContainer.html()
  //                 .replace(/<br\s*[\/]?>/gi, ' '))
  //                 .text()
  //                 .replace(/\s+/, ' ')
  //         );

  //         if (caption.length) {
  //             title = caption;
  //         }
  //     }

  //     if (imgSrc && imgSrc.indexOf('http') !== 0) {
  //         imgSrc = 'http:' + imgSrc;
  //     }

  //     function updateQueryStringParameter(uri, key, value) {
  //         var re = new RegExp("([?&])" + key + "=.*?(&|$)", "i");
  //         var separator = uri.indexOf('?') !== -1 ? "&" : "?";
  //         if (uri.match(re)) {
  //             return uri.replace(re, '$1' + key + "=" + value + '$2');
  //         } else {
  //             return uri + separator + key + "=" + value;
  //         }
  //     }

  //     if (popup) {
  //         url = url.replace('#!', '?');
  //     }
  // 	if(imageId) {
  // 		url = updateQueryStringParameter(url, '_gallery', $element.attr('id'));
  // 		url = encodeURIComponent(updateQueryStringParameter(url, 'shared-image', imageId));
  // 	}

  //     return this.getSocialButtons(wrapper_class, url, $element.attr('id'), imgSrc, title, true);
  // };

  // Gallery.prototype.correctImageSocialButtons = function($imageSharing){

  // if(!$imageSharing.length){
  //     return;
  // }
  // var $example = $imageSharing.eq(0),
  //     correctCss = {};

  // if($example.hasClass('vertical')){
  //     var buttonWidth = $example.find('.social-sharing-button').eq(0).outerWidth();
  //     correctCss.width = buttonWidth;
  //     $example.width(buttonWidth);
  // }

  // var width = $example.width();
  // var height = $example.height();

  // if($example.hasClass('center')){
  //     $.extend(correctCss,{'margin-left': '-' + (width/2) + 'px'})
  // }
  // if($example.hasClass('middle')){
  //     $.extend(correctCss,{'margin-top': '-' + (height/2) + 'px'})
  // }

  // $imageSharing.find('.social-sharing-button.print').on('click',function(){
  //     var image_url = $(this).closest('.supsystic-grid-gallery-image-sharing').data('img-url');
  //     window.open(image_url).print();
  // });

  // $imageSharing.find('.social-sharing-button.mail').on('click',function(){
  //     var $infoElement = $(this).closest('.supsystic-grid-gallery-image-sharing'),
  //         image_id = $infoElement.data('img-id'),
  //         image_title = $infoElement.data('img-title');
  //     var url = window.location.href.replace(window.location.hash,'') + '#' + image_id + '/';

  //     var src = 'mailto:adresse@example.com?subject=' + encodeURIComponent(document.title) + ',' + image_title + '&body=' + url;
  //     var iframe = $('<iframe id="mailtoFrame" src="' + src + '" width="1" height="1" border="0" frameborder="0"></iframe>');

  //     $('body').append(iframe);
  //     window.setTimeout(function(){
  //         iframe.remove();
  //     }, 500);
  // });

  // var self = this;
  // $imageSharing.each(function(){

  //     $(this).css(correctCss);

  //     var thumbnail = $(this).data('img-thumbnail');

  //     if (thumbnail) {

  //         for(var sharingClass in self.socialSharingImageOperators){
  //             var $button = $(this).find('.social-sharing-button.'+sharingClass);
  //             if($button.length){
  //                 var img_url = $(this).data('img-url'),
  //                     img_id = $(this).data('img-id'),
  // 					shareUrlObj = self.urlToObject($button.attr('href')),
  // 					newHref = '';

  // 				// set gallery image for share link
  // 				shareUrlObj.params[self.socialSharingImageOperators[sharingClass]] = thumbnail;
  // 				newHref = self.objectToUrl(shareUrlObj);

  // 				if(img_url) {
  // 					newHref = newHref.replace(
  // 						img_url,
  // 						self.addPopUpHashToUrl(self.socialButtonsUrl, img_id)
  // 					);
  // 				}

  // 				$button.attr('href', newHref);
  //             }
  //         }
  //     }
  // });

  // };

  Gallery.prototype.urlToObject = function (strUrl) {
    if (!strUrl) {
      return null;
    }
    var posQ = strUrl.indexOf('?');
    if (posQ == -1) {
      return null;
    }
    var strQueryParams = strUrl.substr(posQ + 1),
      result = {
        url: strUrl.substr(0, posQ),
        params: {},
      };
    strQueryParams.split('&').forEach(function (part) {
      var item = part.split('=');
      if (item.length >= 2) {
        result.params[item[0]] = decodeURIComponent(item[1]);
      }
    });
    return result;
  };

  Gallery.prototype.objectToUrl = function (specObj) {
    if (!specObj) {
      return null;
    }

    var resUrl = '';
    if (specObj.url) {
      resUrl = specObj.url;
    }
    if (specObj.params) {
      var paramParts = [],
        paramKeys = Object.keys(specObj.params),
        indX = 0;
      for (indX = 0; indX < paramKeys.length; indX++) {
        paramParts.push(encodeURIComponent(paramKeys[indX]) + '=' + encodeURIComponent(specObj.params[paramKeys[indX]]));
      }
      resUrl = resUrl + '?' + paramParts.join('&');
    }
    return resUrl;
  };

  Gallery.prototype.removePopUpHashFromUrl = function (url) {
    var match = url.match(/gg-\d+-\d+/);
    return url.replace(url[url.indexOf(match) - 1] + match, '');
  };

  Gallery.prototype.addPopUpHashToUrl = function (url, hash) {
    if (!hash || !hash.length) {
      return url;
    }
    var prefix = '?';
    if (url.indexOf(prefix) != -1) prefix = '&';
    return url + prefix + hash;
  };

  Gallery.prototype.openHashPopUp = function () {
    var getElementId = function () {
      var search = window.location.search;
      if (search.match(/gg-\d+-\d+/)) {
        return search.match(/gg-\d+-\d+/);
      }

      var hash = window.location.hash;
      if (hash.match(/gg-\d+-\d+/)) {
        return hash.match(/gg-\d+-\d+/);
      }
    };

    var elementId = getElementId(),
      $element = this.$container.find('#' + elementId + ', [data-id="' + elementId + '"]').first();

    if ($element.length) {
      $element.click();
      var $figure;

      if ($element.hasClass('hi-icon')) {
        $figure = $element.closest('figure.grid-gallery-caption');
      } else {
        $figure = $element.children('figure');
      }

      if ($figure.length) {
        $('html, body').animate(
          {
            scrollTop: $figure.offset().top,
          },
          100
        );
      }
    }
  };

  Gallery.prototype.updateQueryParams = function (url, params) {
    for (var param in params) {
      var re = new RegExp('[\\?&]' + param + '=([^&#]*)'),
        match = re.exec(url),
        delimiter,
        value = params[param];

      if (match === null) {
        var hasQuestionMark = /\?/.test(url);
        delimiter = hasQuestionMark ? '&' : '?';

        if (value) {
          url = url + delimiter + param + '=' + value;
        }
      } else {
        delimiter = match[0].charAt(0);

        if (value) {
          url = url.replace(re, delimiter + param + '=' + value);
        } else {
          url = url.replace(re, '');
          if (delimiter === '?' && url.length) {
            url = '?' + url.substr(1);
          }
        }
      }
    }

    return url;
  };

  // The address of the block editor's canvas (blob: or about:srcdoc) can't change: History calls throw there
  // and leave the lightbox half open (arrows, no photo) over the editor. Pages on http(s) are not affected.
  function canChangePopUpUrl() {
    return /^https?:$/.test(window.location.protocol);
  }

  Gallery.prototype.changePopUpHash = function (hash) {
    var galleryId = this.$container.attr('data-gg-id'),
      galleryOpenPopupHashRegex = new RegExp('gg-' + galleryId + '(?:-(\\d+))*'),
      regexFoundGalleryImageId = galleryOpenPopupHashRegex.exec(hash),
      changedUrlDisabled = this.$container.attr('data-popup-disable-changed-url');

    if (changedUrlDisabled !== 'true' && canChangePopUpUrl()) {
      // if image id not exits
      if (!regexFoundGalleryImageId || regexFoundGalleryImageId.length < 2 || !regexFoundGalleryImageId[1]) {
        return;
      }
      this.popupIsOpened = true;

      if (this.ignoreStateChange) {
        this.ignoreStateChange = false;
        return;
      }
      var queryParams = this.updateQueryParams(window.location.search, { _gallery: hash }),
        stateUrl = window.location.pathname + queryParams;

      this.historyStateChange = true;

      if (!this.popupIsInit) {
        if (queryParams === document.location.search) {
          History.replaceState(
            {
              type: 'sc-gallery',
              hash: hash,
              state: 'close',
            },
            document.title,
            window.location.pathname + this.updateQueryParams(window.location.search, { _gallery: null })
          );

          History.pushState(
            {
              type: 'sc-gallery',
              hash: hash,
              state: 'init',
            },
            document.title,
            stateUrl
          );
        } else {
          History.replaceState(
            {
              type: 'sc-gallery',
              hash: hash,
              state: 'init',
            },
            document.title,
            stateUrl
          );
        }

        this.popupIsInit = true;
      } else {
        if (this.disablePopupHistory) {
          History.replaceState(
            {
              type: 'sc-gallery',
              hash: hash,
              state: 'change',
            },
            document.title,
            stateUrl
          );
        } else {
          History.pushState(
            {
              type: 'sc-gallery',
              hash: hash,
              state: 'change',
            },
            document.title,
            stateUrl
          );
        }
      }

      this.historyStateChange = false;
    }
  };

  Gallery.prototype.clearPopUpHash = function () {
    if (!canChangePopUpUrl()) {
      this.popupIsOpened = false;
      return;
    }
    this.historyStateChange = true;

    if (this.disablePopupHistory) {
      History.replaceState(
        {
          type: 'sc-gallery',
          hash: '',
          state: 'close',
        },
        document.title,
        window.location.pathname + this.updateQueryParams(window.location.search, { _gallery: null })
      );
    } else {
      History.pushState(
        {
          type: 'sc-gallery',
          hash: '',
          state: 'close',
        },
        document.title,
        window.location.pathname + this.updateQueryParams(window.location.search, { _gallery: null })
      );
    }

    this.historyStateChange = false;
    this.popupIsOpened = false;
  };

  Gallery.prototype.getRealImgSizeInBrowser = function (arguments) {
    if (!arguments && !arguments.length) {
      return null;
    }
    if (arguments.length > 1) {
      returnType = arguments[1];
    }
    if (arguments.length) {
      $image = arguments[0];
    }

    var returnData = null,
      boundRect = null,
      attrWidth = $image && $image.length ? parseFloat($image.attr('data-gg-original-width') || $image.attr('width')) : null,
      attrHeight = $image && $image.length ? parseFloat($image.attr('data-gg-original-height') || $image.attr('height')) : null,
      cssWidth = null,
      cssHeight = null;
    if ($image && $image.length && $image[0].getBoundingClientRect) {
      boundRect = $image[0].getBoundingClientRect();
    }

    if (returnType == 'h') {
      if (boundRect && boundRect.height) {
        returnData = boundRect.height;
      } else {
        returnData = parseFloat($image.css('height'));
      }
      if ((!returnData || isNaN(returnData)) && attrWidth > 0 && attrHeight > 0) {
        cssWidth = boundRect && boundRect.width ? boundRect.width : parseFloat($image.css('width'));
        if ((!cssWidth || isNaN(cssWidth)) && $image.parent().length) {
          cssWidth = parseFloat($image.parent().css('width'));
        }
        if (cssWidth > 0) {
          returnData = (cssWidth * attrHeight) / attrWidth;
        }
      }
    } else if (returnType == 'w') {
      if (boundRect && boundRect.width) {
        returnData = boundRect.width;
      } else {
        returnData = parseFloat($image.css('width'));
      }
      if ((!returnData || isNaN(returnData)) && attrWidth > 0 && attrHeight > 0) {
        cssHeight = boundRect && boundRect.height ? boundRect.height : parseFloat($image.css('height'));
        if ((!cssHeight || isNaN(cssHeight)) && $image.parent().length) {
          cssHeight = parseFloat($image.parent().css('height'));
        }
        if (cssHeight > 0) {
          returnData = (cssHeight * attrWidth) / attrHeight;
        }
      }
    }

    return returnData;
  };

  Gallery.prototype.lazyLoadTriggerHandler = function () {
    $(window).trigger('scroll');
    $(document).trigger('scroll');

    if (this.$container && this.$container.length) {
      this.$container.trigger('scroll');
      this.$container.find('.grid-gallery-photos, .slimScrollDiv').trigger('scroll');
    }
  };

  Gallery.prototype.lazyLoadStableRefresh = function (waitTime) {
    var self = this,
      galleryType = this.$container.data('gridType'),
      baseDelay = parseInt(waitTime, 10);

    if (isNaN(baseDelay) || baseDelay < 0) {
      baseDelay = 400;
    }

    $.each([0, 120, baseDelay + 80, baseDelay + 450, 1600], function (index, delay) {
      setTimeout(function () {
        self.lazyLoadTriggerHandler();

        if (galleryType == 4) {
          $(document).trigger('ggMosaicResizedEvent');
          $(window).trigger('resize');
        } else if (self.wookmark) {
          self.wookmark.trigger('refreshWookmark');
        }
      }, delay);
    });
  };
  Gallery.prototype.lazyLoadDistanceRefresh = function (waitTime) {
    var self = this,
      galleryType = this.$container.data('gridType');

    if (typeof waitTime == 'undefined') {
      waitTime = 400;
    }

    // need run function once at every load
    if (self.ggLazyTimeOut) {
      clearTimeout(self.ggLazyTimeOut);
    }
    self.ggLazyTimeOut = setTimeout(function () {
      setTimeout(function () {
        $.each(self.$elements, function (index, el) {
          var $el = $(el);
          if ($el.data('grid-gallery-type') == 'polaroid') {
            self.polaroidCaptionCalculate($el);
          }
        });
      }, waitTime + 50);

      switch (galleryType) {
        case 4:
          $(document).trigger('ggMosaicResizedEvent');
          break;
        case 0:
          if (typeof self.setCaptionOnHoverImage == 'function') {
            self.setCaptionOnHoverImage();
          }
          // if hidden images  not showing
          setTimeout(function () {
            self.lazyLoadTriggerHandler();
            setTimeout(function () {
              if (self.wookmark) {
                self.wookmark.trigger('refreshWookmark');
              }
            }, 50);
          }, waitTime + 60); //450); // animation transition time
          break;
        case 1:
          if (typeof self.setCaptionOnHoverImage == 'function') {
            self.setCaptionOnHoverImage();
          }
          $.each(self.$elements, function (index, el) {
            var $el = $(el);
            if ($el.data('grid-gallery-type') == '3d-cube') {
              self.changeImageHeightFor3dCubeEffect($el, $el.width(), $el.find('img').length ? $el.find('img').height() : $el.height());
            }
          });
        case 2:
        case 3:
        default:
          //self.initWookmark();
          // if hidden images  not showing
          setTimeout(function () {
            self.lazyLoadTriggerHandler();
            self.initWookmark();
          }, waitTime + 50); //450); // animation transition time
          break;
      }
    }, 100);
  };

  Gallery.prototype.initLazyLoad = function () {
    var self = this,
      hoverImgSrc = this.$container.data('image-on-hover');
    /*if(hoverImgSrc && hoverImgSrc.length) {
			// lazy load not work for image on hover
			return;
		}*/
    var showMoreCategory = this.$container.find('.showMoreCategory'),
      effect = this.$container.data('lazyload-effect'),
      duration = this.$container.data('lazyload-effect-duration'),
      $lazyImages = this.$container.find('.ggLazyImg');

    if (!$lazyImages.length) {
      return;
    }

    if (typeof effect == 'undefined') {
      effect = 'show';
      duration = 400;
    }
    var waitTime = effect == 'fadeIn' ? 200 : duration;

    self.ggLazyTimeOut = null;
    $lazyImages.ggLazyLoad({
      data_attribute: 'gg-real-image-href',
      threshold: 50,
      failure_limit: $lazyImages.length,
      effect: effect,
      effectspeed: duration,
      skip_invisible: showMoreCategory.length > 0,
      load: function (event) {
        var image = $(this);
        self.lazyLoadDistanceRefresh(waitTime);
        if (self.$container.data('gridType') != 0) {
          image.closest('div .crop').css('height', '');
        }
        image.closest('figure').css('height', 'auto');
        if (self.$container.data('gridType') == 2 && self.$elements) {
          setTimeout(function () {
            self.resizeElementHeight(image, image.closest('figure'));
          }, waitTime + 20); //460); // animation transition time + 20ms
        }
        image.promise('fx').done(function () {
          self.refreshLayoutAfterImageLoad();
        });
      },
    });

    self.lazyLoadStableRefresh(waitTime);
  };

  Gallery.prototype.refreshLayoutAfterImageLoad = function () {
    var galleryType = this.$container.data('gridType');

    if (!this.$container || !this.$container.length || !this.$container.is(':visible')) {
      return;
    }

    this.setImagesHeight();
    this.resizeHorizontalElements();

    if (galleryType == 4) {
      $(document).trigger('ggMosaicResizedEvent');
      $(window).trigger('resize');
    } else if (this.wookmark) {
      this.wookmark.trigger('refreshWookmark');
    } else {
      this.initWookmark();
    }

    if (typeof this.setCaptionOnHoverImage == 'function') {
      this.setCaptionOnHoverImage();
    }

    this.setIconsPosition();
    this.lazyLoadTriggerHandler();
  };

  Gallery.prototype.initImageLoadLayoutRefresh = function () {
    var self = this,
      $images = this.$container.find('img.ggImg, figure.grid-gallery-caption img'),
      refreshTimer = null;

    if (this.imageLoadLayoutRefreshInitialized || !$images.length) {
      return;
    }

    this.imageLoadLayoutRefreshInitialized = true;

    function hasPendingLayoutWork() {
      return (
        $images.filter(function () {
          return !this.complete || !this.naturalWidth || !this.naturalHeight;
        }).length > 0 ||
        self.$container.find('img.ggNotInitImg').length > 0 ||
        (self.$container.data('gridType') == 4 && self.$container.height() < 1)
      );
    }

    function refresh() {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(function () {
        self.refreshLayoutAfterImageLoad();
      }, 60);
    }

    $images.off('.sggLayoutReady').one('load.sggLayoutReady error.sggLayoutReady', refresh);

    $.each([0, 150, 400, 900, 1800, 3600, 6000], function (index, delay) {
      setTimeout(function () {
        if (hasPendingLayoutWork()) {
          refresh();
        }
      }, delay);
    });
  };

  Gallery.prototype.init = function () {
    //this.$container.imagesLoaded().done($.proxy(function () {
    var self = this;
    this.setImagesHeight();
    var galleryBeforeInitId = 'GalleryBeforeInit' + this.galleryContainerId;

    setTimeout(() => {
      $(document).trigger(galleryBeforeInitId, [this]);
    }, 10);

    this.hidePreloader();
    this.showCaption();
    this.initRowsMode();
    this.initHorizontalGalleryType();
    this.initQuicksand();

    if (this.$container.attr('data-fullscreen') == 'true') {
      this.correctFullScreenWidthGallery();
      $(window).resize(function () {
        self.correctFullScreenWidthGallery();
      });
    }

    this.initHorizontalMode();
    this.setOverlayTransparency();
    this.initCaptionCalculations();
    this.initCaptionEffects();
    this.hideTitleTooltip();
    this.initPagination();

    this.initPopup();

    this.setMouseShadow();
    this.setImageOverlay();

    this.loadFontFamily();
    this.hidePopupCaptions();
    this.preventImages();
    this.initWookmark();
    this.initJustified();
    this.initCategories();
    this.setIconsPosition();

    this.correctMargin();
    this.initControll();
    this.showGalleryParts();
    this.initLazyLoad();
    this.initImageLoadLayoutRefresh();

    this.initSocialSharing();

    // iOS Safari fix
    setTimeout(function () {
      if (self.wookmark) {
        self.wookmark.trigger('refreshWookmark');
      }
    }, 500);

    setTimeout(function () {
      self.openHashPopUp();
    }, 500);

    // The PRO version listens for this event only after init() returns. jQuery 3 runs ready() callbacks later, but the
    // jQuery 2 some themes load runs them at once on a ready page: then the event waits for the next turn.
    var afterInitNow = true;
    $(document).ready(function () {
      if (afterInitNow) {
        setTimeout(function () {
          $(document).trigger('GalleryAfterInit', self);
        }, 0);
      } else {
        $(document).trigger('GalleryAfterInit', self);
      }
    });
    afterInitNow = false;

    var galleryId = this.$container.attr('data-gg-id'),
      openByLinkRegexp = new RegExp('#gg-open-' + galleryId + '(\\-([\\d]+))*$');

    History.Adapter.bind(window, 'statechange', function (event) {
      var state = History.getState();

      // self.historyStateChange if true means manual update state and we need skip this event
      if (!self.historyStateChange) {
        if ((state.data.type !== 'sc-gallery' && self.popupIsOpened) || (state.data.type === 'sc-gallery' && (state.data.state === 'close' || state.data.state === 'hashchange') && self.popupIsOpened)) {
          if (self.popupType == 'pretty-photo') {
            this.$prettyPhoto && this.$prettyPhoto.close();
          }

          if (self.popupType == 'colorbox') {
            $.colorbox && $.colorbox.close();
          }

          if (self.popupType == 'photobox') {
            window._photobox && window._photobox.close();
          }

          if (self.popupType == 'pswp') {
            window.SggLightbox && window.SggLightbox.close();
          }
        }

        // On history open image
        if (state.data.type === 'sc-gallery' && state.data.hash && state.data.state !== 'close') {
          self.ignoreStateChange = true;

          var $el = self.$container.find('#' + state.data.hash + ', [data-id="' + state.data.hash + '"]').first();

          if (self.popupIsOpened) {
            if (self.popupType == 'pretty-photo' && this.$prettyPhoto) {
              var href = $el.attr('href'),
                index = this.$prettyPhoto.getImagesList().indexOf(href);
              this.$prettyPhoto.changePage(index);
            }

            if (self.popupType == 'colorbox') {
              $.colorbox.resizeResponsive($el);
            }

            if (self.popupType == 'photobox') {
              var images = window._photobox.getImages(),
                href = $el.attr('href');

              for (var i = 0; i < images.length; i++) {
                if (images[i][0] == href || images[i][0] == 'http:' + href || images[i][0] == 'https:' + href) {
                  window._photobox.changeImage(i);
                }
              }
            }
          } else {
            $el.trigger('click');
          }
        }
      }
    });

    //check url and show popups
    //options "Open by link in popup"
    function checkUrl() {
      var hash = window.location.hash,
        matches = openByLinkRegexp.exec(hash);

      if (matches) {
        History.replaceState(
          {
            type: 'sc-gallery',
            hash: '',
            state: 'hashchange',
          },
          document.title,
          window.location.pathname
        );

        var position = matches[2] ? 'eq(' + (matches[2] - 1) + ')' : 'first';
        self.$container.find('.gg-link:' + position + ', .hi-icon:' + position).trigger('click');
      }
    }

    $(window).on('hashchange', function (event) {
      checkUrl();
    });

    $(document).ready(function () {
      checkUrl();
    });

    //}, this));

    $(window).on(
      'resize',
      $.proxy(function () {
        this.correctMargin();
        this.resizeHorizontalElements();
        this.initHorizontalMode();
      }, this)
    );
  };

  Gallery.prototype.resizeHorizontalElements = function () {
    var self = this;
    if (this.$container.data('gridType') == 2 && this.$elements) {
      this.$elements.each(function () {
        var element = $(this),
          image = element.find('img');
        if (image) {
          self.resizeElementHeight(image, element);
        }
      });
      // Justified rows set the sizes again after the Horizontal ones
      if (this.justifyRows) {
        this.justifyRows();
      }
    }
  };

  /**
   * Justified rows (Horizontal type with "Justified rows" on): every full row fills the width of the gallery and
   * gets the height that keeps the proportions of its images, as close as possible to the chosen Image height; the
   * last row keeps that height. Not with the horizontal scroll or the polaroid frame, which size the images
   * themselves.
   */
  Gallery.prototype.initJustified = function () {
    var self = this,
      setting = this.$container.attr('data-justified'),
      $holder = this.$container.find('.grid-gallery-photos').first(),
      horizontalScroll = this.$container.data('horizontal-scroll'),
      lastWidth = 0,
      timer = null;
    if (!setting || this.$container.data('gridType') != 2 || !$holder.length) {
      return;
    }
    if ((horizontalScroll && horizontalScroll.enabled) || this.$container.find('[data-grid-gallery-type="polaroid"]').length) {
      return;
    }
    $holder.addClass('gg-justified').css('justify-content', { left: 'flex-start', center: 'center', right: 'flex-end' }[this.areaPosition] || 'flex-start');

    function figures() {
      return self.$container.find('figure.grid-gallery-caption').filter(function () {
        return $(this).css('display') !== 'none' && !$(this).hasClass('hidden-item');
      });
    }

    function place(row, height) {
      height = Math.max(20, Math.floor(height * 100) / 100);
      row.forEach(function (item) {
        var width = Math.floor(item.ratio * height * 100) / 100;
        item.$el.css({ width: width + 'px', height: height + 'px' });
        item.$el.find('.crop').first().css({ width: '100%', height: height + 'px' });
        item.$img.css({ width: '100%', height: height + 'px', maxWidth: 'none', objectFit: 'cover' });
      });
    }

    this.justifyRows = function () {
      var width = $holder.width() - 1,
        gap = parseInt(self.$container.data('offset'), 10) || 0,
        target = parseInt(setting, 10),
        row = [],
        sum = 0;
      if (width < 60) {
        // Still hidden behind the preloader: try again a little later
        clearTimeout(timer);
        timer = setTimeout(self.justifyRows, 200);
        return;
      }
      lastWidth = width;
      if (!target) {
        // Image height in percents: the height the Horizontal type gave the first image
        target = parseInt(figures().first().find('img').first().height(), 10) || 240;
        setting = String(target);
      }
      figures().each(function () {
        var $el = $(this),
          $img = $el.find('img').first();
        if (!$img.length) {
          return;
        }
        var sizes = self.getOriginalImageSizes($img.get(0)),
          item = { $el: $el, $img: $img, ratio: sizes.width > 0 && sizes.height > 0 ? sizes.width / sizes.height : 1.5 },
          height;
        row.push(item);
        sum += item.ratio;
        // The height at which this row fills the width; at or below the chosen height the row is full
        height = (width - row.length * gap) / sum;
        if (height > target) {
          return;
        }
        if (row.length > 1) {
          var before = (width - (row.length - 1) * gap) / (sum - item.ratio);
          // Ending the row before this image is closer to the chosen height: this image starts the next row
          if (before - target < target - height) {
            place(row.slice(0, -1), before);
            row = [item];
            sum = item.ratio;
            height = (width - gap) / sum;
            if (height > target) {
              return;
            }
          }
        }
        place(row, height);
        row = [];
        sum = 0;
      });
      if (row.length) {
        place(row, Math.min(target, (width - row.length * gap) / sum));
      }
    };

    this.justifyRows();
    // Again when the width of the gallery changes, and after the category filter or more images
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        if (Math.abs($holder.width() - 1 - lastWidth) > 1) {
          clearTimeout(timer);
          timer = setTimeout(self.justifyRows, 80);
        }
      }).observe($holder.get(0));
    } else {
      $(window).on('resize', function () {
        clearTimeout(timer);
        timer = setTimeout(self.justifyRows, 120);
      });
    }
    this.$container.on('click', '.grid-gallery-nav a, .gg-show-more, .gg-pagination a, [data-tag]', function () {
      setTimeout(self.justifyRows, 120);
      setTimeout(self.justifyRows, 700);
    });
    $(window).on('load', function () {
      self.justifyRows();
    });
  };

  Gallery.prototype.resizeElementHeight = function (image, element) {
    var imageHeight = parseInt(image.css('height'));
    if (!isNaN(imageHeight) && !element.hasClass('initialized')) {
      element.css('height', Math.floor(imageHeight - 1) + 'px');
    }
    if (!image.hasClass('ggLazyImg')) {
      image.removeClass('ggNotInitImg');
      this.polaroidCaptionCalculate(element);
    }
  };

  window.initGridGallery = function (el, autoInit) {
    var makeSelector = function (el) {
      return '#' + el.id;
    };
    return new Gallery(makeSelector(el), autoInit);
  };

  window.contentLoaded = function () {
    var $galleries = $(".grid-gallery:not('.initialized')").filter(function () {
        return isPrinted(this);
      }),
      $promise = new $.Deferred().resolve();

    if ($galleries.length > 0) {
      $.each($galleries, function (i, el) {
        $promise = $promise.then(function () {
          // Other initialization triggers may have handled this element while queued.
          if (!$(el).hasClass('initialized')) {
            return new Gallery(el, true);
          }
        });
      });
    }

    $('.crop').css('display', 'block');
  };

  if (!init) {
    var hammer = new Hammer_gg(document),
      $anyGallery = $('.grid-gallery:first'),
      isMobile = parseInt($anyGallery.attr('data-is-mobile'));
    // only if mobile, because "mouse dragg" include for this event
    if (!isNaN(isMobile) && isMobile) {
      // On swipe click next prev button in active popup
      hammer.on('swipeleft swiperight', function (event) {
        if (event.type == 'swipeleft') {
          $('#colorbox:visible #cboxNext, .pp_pic_holder a.pp_arrow_next, #cboxOverlay:visible #pbNextBtn').click();
        } else {
          $('#colorbox:visible #cboxPrevious, .pp_pic_holder a.pp_arrow_previous, #cboxOverlay:visible #pbPrevBtn').click();
        }
      });
    }
    init = true;
  }

  $(document)
    .ready(function () {
      contentLoaded();
    })
    .ajaxComplete(function () {
      contentLoaded();
    });

  if (jQuery('body').hasClass('oceanwp-theme')) {
    function oceanwpFixedFooter() {
      $('#main').css('min-height', '0px');
    }
    jQuery(window).resize(function () {
      oceanwpFixedFooter();
    });
    jQuery(document).ready(function () {
      setTimeout(function () {
        oceanwpFixedFooter();
      }, 3000);
    });
  }

  // added Gallery initialization by trigger
  $(document).on('ggFirInitialize', function () {
    contentLoaded();
  });

  // Elementor's editor preview iframe (widgets with is_reload_preview_required)
  // reloads the whole preview document without re-firing a jQuery-visible
  // document ready/ajaxComplete cycle for this script, so a gallery dropped
  // there stays stuck un-initialized. Watch for .grid-gallery containers
  // showing up anywhere in the DOM and initialize them same as
  // contentLoaded() does elsewhere - it already skips anything with the
  // "initialized" class, so this is a no-op on normal pages.
  if (typeof MutationObserver !== 'undefined' && document.body) {
    var ggObserver = new MutationObserver(function (mutations) {
      var found = false;
      mutations.forEach(function (mutation) {
        Array.prototype.forEach.call(mutation.addedNodes || [], function (node) {
          if (node.nodeType !== 1) {
            return;
          }
          if ((node.classList && node.classList.contains('grid-gallery')) || $(node).find('.grid-gallery').length) {
            found = true;
          }
        });
      });
      if (found) {
        contentLoaded();
      }
    });
    ggObserver.observe(document.body, { childList: true, subtree: true });
  }

  (function initThumbnailDescriptionTooltip() {
    var $tooltip = $('<div class="gg-thumbnail-description-tooltip" role="tooltip">').appendTo('body').hide();

    function placeTooltip($trigger) {
      var text = $trigger.attr('data-tooltip') || '';
      var offset = $trigger.offset();
      var left;
      var top;

      if (!text || !offset) {
        $tooltip.hide();
        return;
      }

      $tooltip.text(text).show();
      left = offset.left + $trigger.outerWidth() / 2 - $tooltip.outerWidth() / 2;
      top = offset.top - $tooltip.outerHeight() - 10;

      left = Math.max(8, Math.min(left, $(window).scrollLeft() + $(window).width() - $tooltip.outerWidth() - 8));
      if (top < $(window).scrollTop() + 8) {
        top = offset.top + $trigger.outerHeight() + 10;
      }

      $tooltip.css({ left: left, top: top });
    }

    $(document)
      .on('mouseenter mouseover focus', '.gg-thumbnail-description-help', function () {
        placeTooltip($(this));
      })
      .on('click touchstart', '.gg-thumbnail-description-help', function (event) {
        event.preventDefault();
        event.stopPropagation();
        placeTooltip($(this));
      })
      .on('mouseleave blur', '.gg-thumbnail-description-help', function () {
        $tooltip.hide();
      });

    $(window).on('scroll resize', function () {
      $tooltip.hide();
    });
  })();

  //if a customer enter an e-mail for image link in gallery he'll get a mailto: link
  $('a.gg-link').each(function () {
    var gLink = $(this).attr('href');
    var reg = /[0-9a-z_]+@[0-9a-z_]+\.[a-z]{2,5}/i;
    if (gLink) {
      var isEmail = gLink.match(reg);
      if (isEmail) {
        $(this).attr('href', 'mailto:' + isEmail[0]);
      }
    }
  });

  jQuery(document).ready(function () {
    jQuery('.supSocialIconBookmarkBtn').click(function () {
      alert('Please press Ctrl+D (Cmd+D on Mac) to add this page to your bookmarks.');
    });
    setTimeout(function () {
      jQuery('body')
        .find('.supsystic-social-sharing')
        .each(function (key, value) {
          var summary = 0;
          jQuery(this)
            .find('.social-sharing-button')
            .each(function (key2, value2) {
              if (jQuery(this).parent().hasClass('supsystic-social-sharing-popup')) return;
              var networks = jQuery(this).attr('data-networks');
              networks = jQuery.parseJSON(networks);
              var attachId = jQuery('.supsystic-social-sharing').eq(key).closest('[data-attachment-id]').attr('data-attachment-id');
              if (typeof attachId != 'undefined') {
                var nid = jQuery(this).attr('data-nid');
                var counter = networks[attachId][nid];
                if (parseInt(counter) && !isNaN(counter)) {
                  summary = summary + parseInt(counter);
                }
                var counterWrapper = '';
                counter = String(counter).replace(/&/g, '&amp;').replace(/</g, '&lt;');
                if (jQuery(this).hasClass('counter-standard')) {
                  jQuery(this).find('.counter-wrap.standard').remove('');
                  counterWrapper = '<div class="counter-wrap standard"><span class="counter">' + counter + '</span></div>';
                }
                if (jQuery(this).hasClass('counter-arrowed')) {
                  jQuery(this).find('.counter-wrap.arrowed').remove('');
                  counterWrapper = '<div class="counter-wrap arrowed"><span class="counter">' + counter + '</span></div>';
                }
                if (jQuery(this).hasClass('counter-white-arrowed')) {
                  jQuery(this).find('.counter-wrap.white-arrowed').remove('');
                  counterWrapper = '<div class="counter-wrap white-arrowed"><span class="counter">' + counter + '</span></div>';
                }
                var attachId = jQuery(this).append(counterWrapper);
              }
            });
          summary = '<span>Shares</span> <span>' + summary + '</span>';
          jQuery(this).closest('a').find('.supsystic-social-sharing-total-counter.counter-wrap').html(summary);
        });
    }, 1000);
  });
})(jQuery);
