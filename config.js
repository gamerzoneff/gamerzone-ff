(function (global) {
  'use strict';

  /**
   * GamerZone FF Cloud Configuration
   * ---------------------------------------------------------
   * Fill these values before deploying to Firebase Hosting, OR
   * enter them inside Admin Panel -> "Cloud Setup" to test locally
   * and export your ready-to-paste config.js.
   *
   * Leave blank to run in instant Local Mode (IndexedDB).
   */
  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyBRNkCG3rgPxE-_InVeyrW08sQuN1-DLV8',
    authDomain: 'gamerzone-ff.firebaseapp.com',
    projectId: 'gamerzone-ff',
    storageBucket: 'gamerzone-ff.firebasestorage.app',
    messagingSenderId: '615021406794',
    appId: '1:615021406794:web:1ee7bd91c74c4dcda554b3',
    measurementId: 'G-W4HHK9WNHX'
  };

  const DEFAULT_CLOUD_CONFIG = {
    supabaseUrl: 'https://zjxopjomwhsexgxrhxdp.supabase.co',
    supabaseAnonKey: 'sb_publishable_f1iDw6-4wPA35dm-lLACXw_iGXTiVhw',
    cloudinaryCloudName: 'o4hlbdhx',
    cloudinaryUploadPreset: 'gamerzone_upload',
    upiId: 'paytmqr68l0hc@ptys',
    upiName: 'Alok Barman',
    paytmVerifierUrl: ''
  };

  const OVERRIDE_KEY = 'gamerzone_cloud_config_override_v1';

  function getCloudConfig() {
    try {
      const saved = localStorage.getItem(OVERRIDE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const savedUpiName = (parsed.upiName || '').trim();
        return {
          supabaseUrl: (parsed.supabaseUrl || DEFAULT_CLOUD_CONFIG.supabaseUrl || '').trim(),
          supabaseAnonKey: (parsed.supabaseAnonKey || DEFAULT_CLOUD_CONFIG.supabaseAnonKey || '').trim(),
          cloudinaryCloudName: (parsed.cloudinaryCloudName || DEFAULT_CLOUD_CONFIG.cloudinaryCloudName || '').trim(),
          cloudinaryUploadPreset: (parsed.cloudinaryUploadPreset || DEFAULT_CLOUD_CONFIG.cloudinaryUploadPreset || '').trim(),
          upiId: (parsed.upiId || DEFAULT_CLOUD_CONFIG.upiId || '').trim(),
          upiName: (!savedUpiName || /^gamerzone(\s*ff)?$/i.test(savedUpiName)) ? DEFAULT_CLOUD_CONFIG.upiName : savedUpiName,
          paytmVerifierUrl: (parsed.paytmVerifierUrl || DEFAULT_CLOUD_CONFIG.paytmVerifierUrl || '').trim()
        };
      }
    } catch {
      // Ignore storage error
    }
    return { ...DEFAULT_CLOUD_CONFIG };
  }

  function saveCloudConfigOverride(cfg) {
    localStorage.setItem(OVERRIDE_KEY, JSON.stringify({
      supabaseUrl: (cfg.supabaseUrl || '').trim(),
      supabaseAnonKey: (cfg.supabaseAnonKey || '').trim(),
      cloudinaryCloudName: (cfg.cloudinaryCloudName || '').trim(),
      cloudinaryUploadPreset: (cfg.cloudinaryUploadPreset || '').trim(),
      upiId: (cfg.upiId || DEFAULT_CLOUD_CONFIG.upiId || '').trim(),
      upiName: (cfg.upiName || DEFAULT_CLOUD_CONFIG.upiName || '').trim(),
      paytmVerifierUrl: (cfg.paytmVerifierUrl || '').trim()
    }));
  }

  function clearCloudConfigOverride() {
    localStorage.removeItem(OVERRIDE_KEY);
  }

  global.GZConfig = {
    FIREBASE_CONFIG,
    DEFAULT_CLOUD_CONFIG,
    getCloudConfig,
    saveCloudConfigOverride,
    clearCloudConfigOverride
  };
})(window);
