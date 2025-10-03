<?php
/**
 * Amelia Restricted Access Uninstall Script
 *
 * This file is called when the plugin is uninstalled.
 * It cleans up any data created by the plugin.
 *
 * @package AmeliaRestrictedAccess
 */

// If uninstall not called from WordPress, exit.
if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

// Remove all plugin meta data.
delete_post_meta_by_key( '_ara_is_restricted' );
delete_post_meta_by_key( '_ara_access_code' );
delete_post_meta_by_key( '_ara_code_hashed' );

// Clear any cached data.
wp_cache_flush();