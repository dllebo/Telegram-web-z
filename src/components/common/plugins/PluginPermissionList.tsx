import { memo } from '../../../lib/teact/teact';

import type { PluginPermission } from '../../../util/plugins';
import { PLUGIN_PERMISSION_INFO } from '../../../util/plugins';

import useLang from '../../../hooks/useLang';

import Checkbox from '../../ui/Checkbox';

import styles from './PluginPermissionList.module.scss';

type OwnProps = {
  requestedPermissions: PluginPermission[];
  grantedPermissions: PluginPermission[];
  onChange: (permission: PluginPermission, isGranted: boolean) => void;
};

const PluginPermissionList = ({ requestedPermissions, grantedPermissions, onChange }: OwnProps) => {
  const lang = useLang();

  return (
    <div className={styles.permissions}>
      <strong>{lang('PluginPermissionsTitle')}</strong>
      <p>{lang('PluginPermissionsNote')}</p>
      {requestedPermissions.length ? (
        <div className={styles.list}>
          {requestedPermissions.map((permission) => {
            const info = PLUGIN_PERMISSION_INFO[permission];

            return (
              <Checkbox
                key={permission}
                label={lang(info.labelKey)}
                subLabel={lang(info.descriptionKey)}
                checked={grantedPermissions.includes(permission)}
                onCheck={(isGranted) => onChange(permission, isGranted)}
              />
            );
          })}
        </div>
      ) : (
        <p>{lang('PluginPermissionsNone')}</p>
      )}
    </div>
  );
};

export default memo(PluginPermissionList);
