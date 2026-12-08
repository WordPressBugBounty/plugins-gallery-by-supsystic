<?php
class GridGallery_Optimization_Model_Cdn extends RscSgg_Mvc_Model
{
  protected $table;

  public static function getServiceOptionName()
  {
    return 'sgg_cdn_service_settings';
  }

  public function __construct()
  {
    parent::__construct();
    $this->table = $this->db->prefix . 'gg_cdn';
  }

  // check only table exist
  public function checkRequirements()
  {
    $requirements = [];

    $queryCdnTable = "SHOW TABLES LIKE '" . $this->table . "'";
    $tablesCdnList = $this->db->get_results($queryCdnTable, OBJECT_K);
    if (count($tablesCdnList) == 0) {
      $requirements[] = translate('Table ' . $this->table . ' not exists! Please reactivate this plugin!');
    }
    return count($requirements) > 0 ? $requirements : false;
  }

  public function getCurrentServerName()
  {
    // Not every caller is an HTTP request any more - the settings page and the
    // auto-CDN cron event both read these settings, and WP-CLI has no
    // HTTP_HOST at all.
    if (!empty($_SERVER['HTTP_HOST'])) {
      return sanitize_text_field($_SERVER['HTTP_HOST']);
    }

    return function_exists('wp_parse_url') ? (string) wp_parse_url(site_url(), PHP_URL_HOST) : '';
  }

  public function getServiceSettings()
  {
    $imgCdnSett = @unserialize(get_option(self::getServiceOptionName(), null), ['allowed_classes' => false]);

    // reset invalid configuration
    if (empty($imgCdnSett['current']) || empty($imgCdnSett['setting']) || empty($imgCdnSett['setting'][$imgCdnSett['current']])) {
      $imgCdnSett = [
        'current' => 'keycdn',
        'setting' => [
          'keycdn' => [
            'zone_name' => $this->getCurrentServerName(),
            // 'u_name' => null,
            // 'u_pass' => null,
            // 'base_ftp_path' => null
          ],
        ],
      ];
    }
    return $imgCdnSett;
  }

  public static function saveServiceSettings($settings)
  {
    $prepareSett = serialize($settings);
    if ($prepareSett) {
      update_option(self::getServiceOptionName(), $prepareSett);
      return true;
    }
    return false;
  }

  public static function getTransferServiceNameByCode($code)
  {
    $name = null;
    if ($code == 'keycdn') {
      $name = 'KeyCDN';
    }
    return $name;
  }

  public function extendGalleryList(&$galleryList)
  {
    if (count($galleryList)) {
      foreach ($galleryList as $gallObj) {
        $galleryIds[] = $gallObj->id;
      }

      $galleryIdsStr = implode(',', $galleryIds);
      $querySel = $this->getQueryBuilder()->select('gallery_id, last_transfer_date, service_code, size')->from($this->table)->where('gallery_id', 'in', $galleryIdsStr);
      $cdnInfo = $this->db->get_results($querySel->build(), OBJECT_K);

      if (count($cdnInfo) > 0) {
        foreach ($galleryList as $key => $gallObj) {
          if (isset($cdnInfo[$gallObj->id])) {
            $gallObj->cdn_last_transfer_date = date('d.m.Y', strtotime($cdnInfo[$gallObj->id]->last_transfer_date));
            $gallObj->cdn_service_code = $cdnInfo[$gallObj->id]->service_code;
            $gallObj->cdn_service_name = self::getTransferServiceNameByCode($cdnInfo[$gallObj->id]->service_code);
            $gallObj->cdn_size = number_format($cdnInfo[$gallObj->id]->size / 1048576, 2);
          }
        }
        return true;
      }
    }
    return false;
  }

  public function save($params)
  {
    if (isset($params['gallery_id']) && isset($params['last_transfer_date']) && isset($params['service_code']) && isset($params['size'])) {
      // The query builder only puts quotes around a value: the values go to the database through
      // $wpdb->insert / update, each with its type (the service code is a key such as "keycdn")
      $galleryId = (int) $params['gallery_id'];
      if ($galleryId < 1) {
        return false;
      }
      $row = [
        'last_transfer_date' => (string) $params['last_transfer_date'],
        'service_code' => sanitize_key((string) $params['service_code']),
        'size' => max(0, (int) $params['size']),
      ];
      $formats = ['%s', '%s', '%d'];

      if ($this->isGalleryTransfer($galleryId)) {
        $this->db->update($this->table, $row, ['gallery_id' => $galleryId], $formats, ['%d']);
        return true;
      }

      return $this->db->insert($this->table, ['gallery_id' => $galleryId] + $row, array_merge(['%d'], $formats));
    }
    return false;
  }

  public function isGalleryTransfer($galleryId)
  {
    // check for record Exists
    $querySel = $this->getQueryBuilder()->select('gallery_id')->from($this->table)->where('gallery_id', '=', (int) $galleryId);
    $records = $this->db->get_results($querySel->build());
    return count($records) ? true : false;
  }

  /**
   * Per-gallery transfer stats for the gallery settings page. Null when this
   * gallery has never been pushed to the CDN.
   *
   * @param int $galleryId
   * @return array|null
   */
  public function getStatsByGalleryId($galleryId)
  {
    $galleryId = (int) $galleryId;
    if (!$galleryId) {
      return null;
    }

    $query = $this->getQueryBuilder()->select('gallery_id, last_transfer_date, service_code, size')->from($this->table)->where('gallery_id', '=', $galleryId);

    $row = $this->db->get_row($query->build());
    if (!$row) {
      return null;
    }

    return [
      'last_date' => $row->last_transfer_date ? date('d.m.Y', strtotime($row->last_transfer_date)) : null,
      'service_code' => $row->service_code,
      'service_name' => self::getTransferServiceNameByCode($row->service_code),
      'size_mb' => number_format(((int) $row->size) / 1048576, 2),
    ];
  }

  public function getServiceCodeByGalleryId($galleryId)
  {
    $querySel = $this->getQueryBuilder()->select('service_code')->from($this->table)->where('gallery_id', '=', (int) $galleryId);
    $records = $this->db->get_results($querySel->build(), ARRAY_A);
    if (count($records)) {
      return $records;
    }
    return null;
  }
}
