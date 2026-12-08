<?php

/**
 * Class GridGallery_Overview_Controller
 * Overview page controller
 *
 * @package GridGallery\Overview
 */
class GridGallery_Overview_Controller extends GridGallery_Core_BaseController
{
  /**
   * @param RscSgg_Http_Request $request
   */
  public function indexAction(RscSgg_Http_Request $request)
  {
    return $this->response('@overview/index.twig', [
      'serverSettings' => $this->getServerSettings(),
      'pricing' => $this->getPricing(),
    ]);
  }

  /**
   * The PRO plans with their renewal and the Bundle under them: the shared Supsystic pricing component
   * (assets/pricing, prices and pids in its configs), shown while PRO is not installed.
   * @return string
   */
  protected function getPricing()
  {
    if ($this->getEnvironment()->isPro()) {
      return '';
    }
    $dir = $this->getEnvironment()->getModule('overview')->getLocation() . '/assets/pricing';
    if (!is_file($dir . '/sup-pricing.php')) {
      return '';
    }
    require_once $dir . '/sup-pricing.php';

    return function_exists('sup_pr_render_file') ? sup_pr_render_file($dir . '/configs/gg.json', ['tier' => 1]) : '';
  }

  /**
   * @return base server settings
   */
  protected function getServerSettings()
  {
    global $wpdb;

    return [
      'Operating System' => ['value' => PHP_OS],
      'PHP Version' => ['value' => PHP_VERSION],
      'Server Software' => ['value' => sanitize_text_field($_SERVER['SERVER_SOFTWARE'])],
      'MySQL version' => ['value' => $wpdb->db_version()],
      'MySQLi driver' => ['value' => $wpdb->use_mysqli ? 'Yes' : 'No'],
      'PHP Allow URL Fopen' => ['value' => ini_get('allow_url_fopen') ? 'Yes' : 'No'],
      'PHP Memory Limit' => ['value' => ini_get('memory_limit')],
      'PHP Max Post Size' => ['value' => ini_get('post_max_size')],
      'PHP Max Upload Filesize' => ['value' => ini_get('upload_max_filesize')],
      'PHP Max Script Execute Time' => ['value' => ini_get('max_execution_time')],
      'PHP EXIF Support' => ['value' => extension_loaded('exif') ? 'Yes' : 'No'],
      'PHP EXIF Version' => ['value' => phpversion('exif')],
      'PHP XML Support' => ['value' => extension_loaded('libxml') ? 'Yes' : 'No', 'error' => !extension_loaded('libxml')],
      'PHP CURL Support' => ['value' => extension_loaded('curl') ? 'Yes' : 'No', 'error' => !extension_loaded('curl')],
    ];
  }
}
