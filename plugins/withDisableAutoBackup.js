const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Config Plugin OWASP MASVS-STORAGE:
 * Desabilita o Android Auto Backup automático do SO (android:allowBackup="false")
 * para impedir que o arquivo cifrado micro-erp.db seja copiado para a nuvem do Android
 * sem a respectiva chave isolada no hardware Android Keystore (o que geraria cofre órfão
 * ilegível após troca de aparelho) e impedir extração via `adb backup`.
 */
module.exports = function withDisableAutoBackup(config) {
  return withAndroidManifest(config, (modConfig) => {
    const mainApp = modConfig.modResults.manifest.application?.[0];
    if (mainApp && mainApp.$) {
      mainApp.$['android:allowBackup'] = 'false';
      mainApp.$['android:fullBackupOnly'] = 'false';
    }
    return modConfig;
  });
};
