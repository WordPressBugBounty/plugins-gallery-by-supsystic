<?php

/**
 * Apply settings: the look of one gallery (or of a saved preset) to many galleries of the same type, in batches, with
 * one-click undo of the last apply. Photos, their order and what belongs to a gallery itself stay as they are.
 *
 * @package GridGallery\Galleries\Model
 */
class GridGallery_Galleries_Model_BulkSettings extends GridGallery_Core_BaseModel
{
  /** Galleries changed per request */
  const BATCH = 20;

  /** The last apply: token, time, source, ids of the galleries it changed */
  const UNDO_OPTION = 'sgg_bulk_settings_undo';
  /** Per gallery: its settings before the last apply and a hash of the settings the apply wrote */
  const UNDO_GALLERY_OPTION = 'sgg_bulk_settings_undo_';

  /**
   * Settings of a gallery itself, never copied: type, title, photo order, categories, attributes (PRO), posts and pages
   * as content, membership, the "default settings" flag, editor state, optimization and CDN of its images, sales.
   */
  const KEEP = ['kind', 'title', 'previewImage', 'sort', 'plugins', 'posts', 'pages', 'categories', 'attributes', 'defaultsettings', 'ui', 'cdn', 'optimization', 'ecommerce', 'woo', 'membership'];

  /** Carousels and sliders: what they show (source, layers with their texts, per-slide settings) */
  const KEEP_SLIDER = ['content', 'layers', 'slides'];

  /** Carousels and sliders: which products and posts they show; the way they show them is copied */
  const KEEP_SLIDER_PARTS = [
    'products' => ['include', 'exclude', 'catsInclude', 'catsExclude', 'limit', 'orderby', 'order', 'onlyInStock', 'onlyOnSale', 'onlyFeatured'],
    'posts' => ['postType', 'include', 'exclude', 'catsInclude', 'catsExclude', 'limit', 'orderby', 'order'],
  ];

  /**
   * @param array $source Settings to copy
   * @param array $target Settings of the gallery that gets them
   * @return array
   */
  public static function merge(array $source, array $target)
  {
    $result = $source;
    foreach (self::KEEP as $key) {
      if (array_key_exists($key, $target)) {
        $result[$key] = $target[$key];
      } else {
        unset($result[$key]);
      }
    }
    if (isset($result['slider']) && is_array($result['slider'])) {
      $own = isset($target['slider']) && is_array($target['slider']) ? $target['slider'] : [];
      foreach (self::KEEP_SLIDER as $key) {
        if (array_key_exists($key, $own)) {
          $result['slider'][$key] = $own[$key];
        } else {
          unset($result['slider'][$key]);
        }
      }
      foreach (self::KEEP_SLIDER_PARTS as $part => $keys) {
        if (!isset($result['slider'][$part]) || !is_array($result['slider'][$part])) {
          continue;
        }
        foreach ($keys as $key) {
          if (isset($own[$part]) && is_array($own[$part]) && array_key_exists($key, $own[$part])) {
            $result['slider'][$part][$key] = $own[$part][$key];
          } else {
            unset($result['slider'][$part][$key]);
          }
        }
      }
    }

    return $result;
  }

  /**
   * gallery, carousel or slider
   * @param mixed $data
   * @return string
   */
  public static function typeOf($data)
  {
    return is_array($data) && isset($data['kind']) && in_array($data['kind'], ['carousel', 'slider'], true) ? $data['kind'] : 'gallery';
  }

  /**
   * All galleries: id, title, type.
   * @return array id => ['id', 'title', 'type']
   */
  public function getGalleries()
  {
    $rows = $this->db->get_results("SELECT g.id, g.title, s.data FROM {$this->db->prefix}gg_galleries g LEFT JOIN {$this->db->prefix}gg_settings_sets s ON s.gallery_id = g.id ORDER BY g.id DESC");
    $list = [];
    foreach ((array) $rows as $row) {
      $id = (int) $row->id;
      if (isset($list[$id])) {
        continue;
      }
      $data = is_string($row->data) ? @unserialize($row->data, ['allowed_classes' => false]) : false;
      $list[$id] = ['id' => $id, 'title' => (string) $row->title, 'type' => self::typeOf($data)];
    }

    return $list;
  }

  /**
   * Saved presets whose settings still exist: id, title, type.
   * @return array
   */
  public function getPresets()
  {
    $list = [];
    try {
      $presets = (new GridGallery_Galleries_Model_Preset())->getAll();
    } catch (Exception $e) {
      $presets = [];
    }
    foreach ((array) $presets as $preset) {
      if (!is_object($preset) || !isset($preset->settings) || !is_object($preset->settings) || !is_array($preset->settings->data)) {
        continue;
      }
      $list[] = ['id' => (int) $preset->id, 'title' => html_entity_decode((string) $preset->title, ENT_QUOTES), 'type' => self::typeOf($preset->settings->data)];
    }

    return $list;
  }

  /**
   * @param string $kind gallery|preset
   * @param int $id
   * @return array|null ['kind', 'id', 'title', 'type', 'data']
   */
  public function getSource($kind, $id)
  {
    $id = (int) $id;
    if ($id < 1) {
      return null;
    }
    if ($kind === 'preset') {
      $preset = (new GridGallery_Galleries_Model_Preset())->getById($id);
      if (!$preset || !isset($preset->settings) || !is_object($preset->settings) || !is_array($preset->settings->data)) {
        return null;
      }

      return ['kind' => 'preset', 'id' => $id, 'title' => html_entity_decode((string) $preset->title, ENT_QUOTES), 'type' => self::typeOf($preset->settings->data), 'data' => $preset->settings->data, 'gallery' => (int) $preset->settings->gallery_id];
    }
    if ($kind !== 'gallery') {
      return null;
    }
    $galleries = $this->getGalleries();
    $settings = (new GridGallery_Galleries_Model_Settings())->get($id);
    if (!isset($galleries[$id]) || !$settings || !is_array($settings->data)) {
      return null;
    }

    return ['kind' => 'gallery', 'id' => $id, 'title' => $galleries[$id]['title'], 'type' => self::typeOf($settings->data), 'data' => $settings->data, 'gallery' => $id];
  }

  /**
   * Splits the galleries into those that get the settings and those that are skipped, with the reason.
   * @param array $source getSource()
   * @param int[] $ids
   * @return array ['apply' => int[], 'skip' => [['id', 'title', 'reason' => source|type|missing, 'type']]]
   */
  public function plan(array $source, array $ids)
  {
    $galleries = $this->getGalleries();
    $apply = [];
    $skip = [];
    foreach (array_unique(array_map('intval', $ids)) as $id) {
      if (!isset($galleries[$id])) {
        $skip[] = ['id' => $id, 'title' => '', 'reason' => 'missing', 'type' => ''];
      } elseif ($id === $source['gallery']) {
        $skip[] = ['id' => $id, 'title' => $galleries[$id]['title'], 'reason' => 'source', 'type' => $galleries[$id]['type']];
      } elseif ($galleries[$id]['type'] !== $source['type']) {
        $skip[] = ['id' => $id, 'title' => $galleries[$id]['title'], 'reason' => 'type', 'type' => $galleries[$id]['type']];
      } else {
        $apply[] = $id;
      }
    }

    return ['apply' => $apply, 'skip' => $skip];
  }

  /**
   * Starts an apply: the undo data of the one before is dropped.
   * @param array $source
   * @return string token
   */
  public function start(array $source)
  {
    $this->forgetUndo();
    $token = strtolower(wp_generate_password(16, false));
    update_option(self::UNDO_OPTION, ['token' => $token, 'time' => time(), 'source' => ['kind' => $source['kind'], 'id' => $source['id'], 'title' => $source['title'], 'type' => $source['type']], 'ids' => []], false);

    return $token;
  }

  /**
   * Applies the settings to up to BATCH galleries.
   * @param array $source
   * @param int[] $ids
   * @param string $token start()
   * @return array|null ['applied' => int[], 'skip' => [...]]; null when the token is not the one of the running apply
   */
  public function apply(array $source, array $ids, $token)
  {
    $undo = get_option(self::UNDO_OPTION);
    if (!is_array($undo) || !isset($undo['token']) || !hash_equals((string) $undo['token'], (string) $token)) {
      return null;
    }
    $plan = $this->plan($source, array_slice($ids, 0, self::BATCH));
    $settingsModel = new GridGallery_Galleries_Model_Settings();
    $applied = [];
    foreach ($plan['apply'] as $id) {
      $stored = $settingsModel->get($id);
      $before = $stored && is_array($stored->data) ? $stored->data : [];
      $after = self::merge($source['data'], $before);
      // The settings before the first change of this apply count: a gallery sent twice keeps its first state
      $row = get_option(self::UNDO_GALLERY_OPTION . $id);
      if (!is_array($row) || !isset($row['token']) || $row['token'] !== $undo['token']) {
        update_option(self::UNDO_GALLERY_OPTION . $id, ['token' => $undo['token'], 'before' => $before, 'existed' => (bool) $stored], false);
      }
      if (!$settingsModel->save($id, $after)) {
        $plan['skip'][] = ['id' => $id, 'title' => '', 'reason' => 'error', 'type' => ''];
        continue;
      }
      $row = get_option(self::UNDO_GALLERY_OPTION . $id);
      $row['after'] = md5(serialize($after));
      update_option(self::UNDO_GALLERY_OPTION . $id, $row, false);
      $this->touch($id);
      $applied[] = $id;
      if (!in_array($id, $undo['ids'], true)) {
        $undo['ids'][] = $id;
      }
    }
    update_option(self::UNDO_OPTION, $undo, false);

    return ['applied' => $applied, 'skip' => $plan['skip']];
  }

  /**
   * The last apply that can be undone.
   * @return array|null ['token', 'time', 'source', 'count']
   */
  public function getUndo()
  {
    $undo = get_option(self::UNDO_OPTION);
    if (!is_array($undo) || empty($undo['token']) || empty($undo['ids'])) {
      return null;
    }

    return ['token' => $undo['token'], 'time' => (int) $undo['time'], 'source' => $undo['source'], 'count' => count($undo['ids'])];
  }

  /**
   * Gives up to BATCH galleries of the last apply their settings back. A gallery changed after the apply keeps its
   * settings and is reported.
   * @param string $token
   * @return array|null ['restored' => int[], 'changed' => int[], 'left' => int]
   */
  public function undo($token)
  {
    $undo = get_option(self::UNDO_OPTION);
    if (!is_array($undo) || !isset($undo['token']) || !hash_equals((string) $undo['token'], (string) $token)) {
      return null;
    }
    $settingsModel = new GridGallery_Galleries_Model_Settings();
    $restored = [];
    $changed = [];
    foreach (array_slice($undo['ids'], 0, self::BATCH) as $id) {
      $row = get_option(self::UNDO_GALLERY_OPTION . $id);
      if (is_array($row) && isset($row['token']) && $row['token'] === $undo['token'] && isset($row['after'])) {
        $stored = $settingsModel->get($id);
        $now = $stored && is_array($stored->data) ? $stored->data : null;
        if ($now !== null && md5(serialize($now)) === $row['after']) {
          $back = empty($row['existed'])
            ? false !== $this->db->delete($this->db->prefix . 'gg_settings_sets', ['gallery_id' => (int) $id])
            : $settingsModel->save($id, is_array($row['before']) ? $row['before'] : []);
          if ($back) {
            $this->touch($id);
            $restored[] = $id;
          }
        } else {
          $changed[] = $id;
        }
      }
      delete_option(self::UNDO_GALLERY_OPTION . $id);
    }
    $undo['ids'] = array_values(array_slice($undo['ids'], self::BATCH));
    if ($undo['ids']) {
      update_option(self::UNDO_OPTION, $undo, false);
    } else {
      delete_option(self::UNDO_OPTION);
    }

    return ['restored' => $restored, 'changed' => $changed, 'left' => count($undo['ids'])];
  }

  /**
   * Keeps the changes of the last apply: its undo data is removed.
   */
  public function forgetUndo()
  {
    $undo = get_option(self::UNDO_OPTION);
    if (is_array($undo) && !empty($undo['ids'])) {
      foreach ($undo['ids'] as $id) {
        delete_option(self::UNDO_GALLERY_OPTION . (int) $id);
      }
    }
    delete_option(self::UNDO_OPTION);
  }

  /**
   * The gallery list shows the time of the last change.
   * @param int $id
   */
  protected function touch($id)
  {
    $this->db->update($this->db->prefix . 'gg_galleries', ['modified' => current_time('mysql')], ['id' => (int) $id]);
  }
}
