import { memo, useState } from '@teact';
import { getActions, withGlobal } from '../../../global';
import { selectSharedSettings } from '../../../global/selectors/sharedState';
import useHistoryBack from '../../../hooks/useHistoryBack';
import useLang from '../../../hooks/useLang';
import buildClassName from '../../../util/buildClassName';
import Island, { IslandTitle } from '../../gili/layout/Island';
import Checkbox from '../../ui/Checkbox';
import ListItem from '../../ui/ListItem';
import RangeSlider from '../../ui/RangeSlider';
import SnowfallEffect from '../../common/SnowfallEffect';
import SettingsPlugins from './SettingsPlugins';
import styles from './SettingsN.module.scss';

type OwnProps = { isActive?: boolean; onReset: () => void };
type NSettingsTab = 'deleted' | 'ghost' | 'plugins' | 'visual';
type StateProps = { deletedMessagesCount: number; shouldSaveDeletedMessages: boolean; isGhostModeEnabled: boolean;
  shouldHideTypingStatus: boolean; shouldHideOnlineStatus: boolean; shouldHideReadReceipts: boolean; shouldHideMediaViews: boolean;
  shouldForceSnowfall: boolean; snowfallIntensity: number; snowfallCount: number; snowfallSpeed: number; snowfallSize: number; isSnowfallRandomSize: boolean; };
const SETTINGS_TABS: { id: NSettingsTab; label: 'NTabDeleted' | 'NTabGhost' | 'NTabPlugins' | 'NTabVisual' }[] = [
  { id: 'deleted', label: 'NTabDeleted' }, { id: 'ghost', label: 'NTabGhost' },
  { id: 'plugins', label: 'NTabPlugins' }, { id: 'visual', label: 'NTabVisual' },
];

const SettingsN = ({ isActive, onReset, deletedMessagesCount, shouldSaveDeletedMessages, isGhostModeEnabled,
  shouldHideTypingStatus, shouldHideOnlineStatus, shouldHideReadReceipts, shouldHideMediaViews, shouldForceSnowfall,
  snowfallIntensity, snowfallCount, snowfallSpeed, snowfallSize, isSnowfallRandomSize }: OwnProps & StateProps) => {
  const lang = useLang();
  const [activeTab, setActiveTab] = useState<NSettingsTab>('deleted');
  const { setSettingOption, setSharedSettingOption, updateIsOnline } = getActions();
  useHistoryBack({ isActive, onBack: onReset });
  const handleGhostModeChange = (isEnabled: boolean) => {
    setSettingOption({ isGhostModeEnabled: isEnabled });
    updateIsOnline({ isOnline: !(isEnabled && shouldHideOnlineStatus) });
  };
  const handleHideTypingChange = (isEnabled: boolean) => setSettingOption({ shouldHideTypingStatus: isEnabled });
  const handleHideOnlineChange = (isEnabled: boolean) => { setSettingOption({ shouldHideOnlineStatus: isEnabled }); if (isGhostModeEnabled) updateIsOnline({ isOnline: !isEnabled }); };
  const handleHideReadReceiptsChange = (isEnabled: boolean) => setSettingOption({ shouldHideReadReceipts: isEnabled });
  const handleHideMediaViewsChange = (isEnabled: boolean) => setSettingOption({ shouldHideMediaViews: isEnabled });
  const handleDeletedMessagesChange = (isEnabled: boolean) => setSettingOption({ shouldSaveDeletedMessages: isEnabled });
  return (
    <div className="settings-content custom-scroll">
      <div className={styles.tabs} role="tablist" aria-label={lang('NSettings')}>
        {SETTINGS_TABS.map(({ id, label }) => <button key={id} type="button" role="tab" aria-selected={activeTab === id}
          className={buildClassName(styles.tab, activeTab === id && styles.tabActive)} onClick={() => setActiveTab(id)}>{lang(label)}</button>)}
      </div>
      {activeTab === 'deleted' && <>
        <IslandTitle>{lang('NTabDeleted')}</IslandTitle><Island>
          <ListItem icon="delete" iconBg="red" narrow>{lang('NDeletedSavedCount')}<span className="settings-item__current-value">{deletedMessagesCount}</span></ListItem>
          <Checkbox label={lang('SaveDeletedMessages')} subLabel={lang('NDeletedShowInlineAbout')} checked={shouldSaveDeletedMessages} onCheck={handleDeletedMessagesChange} />
        </Island>
      </>}
      {activeTab === 'ghost' && <>
        <IslandTitle>{lang('GhostMode')}</IslandTitle><Island>
          <Checkbox label={lang('GhostMode')} subLabel={lang('GhostModeAbout')} checked={isGhostModeEnabled} onCheck={handleGhostModeChange} />
        </Island>
        <IslandTitle>{lang('NGhostOptions')}</IslandTitle><Island>
          <Checkbox label={lang('NGhostHideTyping')} subLabel={lang('NGhostHideTypingAbout')} checked={shouldHideTypingStatus} disabled={!isGhostModeEnabled} onCheck={handleHideTypingChange} />
          <Checkbox label={lang('NGhostHideOnline')} subLabel={lang('NGhostHideOnlineAbout')} checked={shouldHideOnlineStatus} disabled={!isGhostModeEnabled} onCheck={handleHideOnlineChange} />
          <Checkbox label={lang('NGhostHideReadReceipts')} subLabel={lang('NGhostHideReadReceiptsAbout')} checked={shouldHideReadReceipts} disabled={!isGhostModeEnabled} onCheck={handleHideReadReceiptsChange} />
          <Checkbox label={lang('NGhostHideMediaViews')} subLabel={lang('NGhostHideMediaViewsAbout')} checked={shouldHideMediaViews} disabled={!isGhostModeEnabled} onCheck={handleHideMediaViewsChange} />
        </Island>
      </>}
      {activeTab === 'plugins' && <SettingsPlugins isActive={isActive} isEmbedded onReset={onReset} />}
      {activeTab === 'visual' && <>
        <IslandTitle>{lang('NVisualTitle')}</IslandTitle><Island>
          <Checkbox label={lang('NSnowfallEnabled')} subLabel={lang('NSnowfallEnabledAbout')} checked={shouldForceSnowfall}
            onCheck={(value) => setSharedSettingOption({ shouldForceSnowfall: value })} />
          <div className={styles.snowPreview}>
            <SnowfallEffect isPreview intensity={snowfallIntensity} count={snowfallCount} speed={snowfallSpeed} size={snowfallSize} randomSize={isSnowfallRandomSize} />
            <span className={styles.previewLabel}>{lang('NSnowfallPreview')}</span>
          </div>
          <RangeSlider label={lang('NSnowfallIntensity')} min={10} max={100} value={snowfallIntensity} onChange={(value) => setSharedSettingOption({ snowfallIntensity: value })} />
          <RangeSlider label={lang('NSnowfallCount')} min={10} max={200} value={snowfallCount} onChange={(value) => setSharedSettingOption({ snowfallCount: value })} />
          <RangeSlider label={lang('NSnowfallSpeed')} min={25} max={200} value={snowfallSpeed} onChange={(value) => setSharedSettingOption({ snowfallSpeed: value })} />
          <RangeSlider label={lang('NSnowfallSize')} min={50} max={180} value={snowfallSize} onChange={(value) => setSharedSettingOption({ snowfallSize: value })} />
          <Checkbox label={lang('NSnowfallRandomSize')} subLabel={lang('NSnowfallRandomSizeAbout')} checked={isSnowfallRandomSize}
            onCheck={(value) => setSharedSettingOption({ isSnowfallRandomSize: value })} />
        </Island>
      </>}
    </div>
  );
};

export default memo(withGlobal<OwnProps>((global): Complete<StateProps> => {
  const { byKey } = global.settings;
  const shared = selectSharedSettings(global);
  const deletedMessagesCount = Object.values(global.messages.deletedByChatId).reduce((sum, items) => sum + items.length, 0);
  return {
    deletedMessagesCount, shouldSaveDeletedMessages: Boolean(byKey.shouldSaveDeletedMessages),
    isGhostModeEnabled: Boolean(byKey.isGhostModeEnabled),
    shouldHideTypingStatus: byKey.shouldHideTypingStatus !== false, shouldHideOnlineStatus: byKey.shouldHideOnlineStatus !== false,
    shouldHideReadReceipts: byKey.shouldHideReadReceipts !== false, shouldHideMediaViews: byKey.shouldHideMediaViews !== false,
    shouldForceSnowfall: Boolean(shared.shouldForceSnowfall), snowfallIntensity: shared.snowfallIntensity ?? 65,
    snowfallCount: shared.snowfallCount ?? 90, snowfallSpeed: shared.snowfallSpeed ?? 100, snowfallSize: shared.snowfallSize ?? 100,
    isSnowfallRandomSize: shared.isSnowfallRandomSize ?? true,
  };
})(SettingsN));