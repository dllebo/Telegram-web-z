import { memo, useEffect, useState } from '../../../lib/teact/teact';

import type { PluginPackage, PluginPermission } from '../../../util/plugins';

import { installPlugin } from '../../../util/plugins';

import useLang from '../../../hooks/useLang';

import Checkbox from '../../ui/Checkbox';
import ConfirmDialog from '../../ui/ConfirmDialog';
import PluginPermissionList from './PluginPermissionList';

type OwnProps = {
  plugin?: PluginPackage;
  onClose: NoneToVoidFunction;
  onInstalled?: NoneToVoidFunction;
};

const PluginInstallDialog = ({ plugin, onClose, onInstalled }: OwnProps) => {
  const lang = useLang();
  const [enableImmediately, setEnableImmediately] = useState(false);
  const [grantedPermissions, setGrantedPermissions] = useState<PluginPermission[]>([]);
  const [isInstalling, setIsInstalling] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    setEnableImmediately(false);
    setGrantedPermissions([]);
    setError(undefined);
  }, [plugin?.manifest.id]);

  const handlePermissionChange = (permission: PluginPermission, isGranted: boolean) => {
    setGrantedPermissions((current) => (
      isGranted
        ? [...current.filter((item) => item !== permission), permission]
        : current.filter((item) => item !== permission)
    ));
  };

  const handleInstall = async () => {
    if (!plugin || isInstalling) return;

    setIsInstalling(true);
    setError(undefined);
    try {
      installPlugin(plugin, enableImmediately, grantedPermissions);
      onInstalled?.();
      onClose();
    } catch {
      setError(lang('PluginInstallFailed'));
    } finally {
      setIsInstalling(false);
    }
  };

  const icon = plugin?.manifest.icon;

  return (
    <ConfirmDialog
      isOpen={Boolean(plugin)}
      title={lang('PluginInstallTitle')}
      text={lang('PluginInstallQuestion')}
      confirmLabel={lang('PluginInstall')}
      confirmHandler={handleInstall}
      isConfirmLoading={isInstalling}
      onClose={onClose}
    >
      {plugin && (
        <div className="plugin-install-dialog">
          <div className="plugin-install-dialog__identity">
            {icon?.startsWith('data:image/') ? (
              <img src={icon} alt="" className="plugin-install-dialog__avatar" />
            ) : (
              <span className="plugin-install-dialog__avatar plugin-install-dialog__emoji">{icon || '🧩'}</span>
            )}
            <div>
              <strong>{plugin.manifest.name}</strong>
              <p>{plugin.manifest.version}{plugin.manifest.author ? ` · ${plugin.manifest.author}` : ''}</p>
            </div>
          </div>
          <p>{plugin.manifest.description}</p>
          <PluginPermissionList
            requestedPermissions={plugin.manifest.permissions || []}
            grantedPermissions={grantedPermissions}
            onChange={handlePermissionChange}
          />
          <p className="text-muted">{lang('PluginSafetyNote')}</p>
          <Checkbox
            label={lang('PluginEnableAfterInstall')}
            checked={enableImmediately}
            onCheck={setEnableImmediately}
          />
          {error && <p className="text-danger">{error}</p>}
        </div>
      )}
    </ConfirmDialog>
  );
};

export default memo(PluginInstallDialog);
