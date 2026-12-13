# Telegram Web Z plugins (API v1)

A plugin package is a UTF-8 JSON file with the `.tgplugin` extension. The same package can be placed in the in-app catalog or sent as a document in a Telegram chat.

Example:

```json
{
  "format": "telegram-web-z-plugin",
  "apiVersion": 1,
  "manifest": {
    "id": "author.example",
    "name": "Example plugin",
    "version": "1.0.0",
    "description": "A short description.",
    "author": "Author",
    "icon": "🧩",
    "permissions": ["ui.read"]
  },
  "source": "document.body.textContent = 'Hello from the plugin';"
}
```

## Current runtime

- The manifest ID must contain 2–64 lowercase letters, digits, dots, underscores or hyphens.
- Package size is limited to 64 KB; JavaScript source is limited to 28 KB.
- An optional icon can be an emoji/text symbol or an embedded PNG, JPEG or WebP data URI. Remote icon URLs are not accepted.
- Plugin JavaScript runs in the app's existing QuickJS widget sandbox only after the user installs the package and opens an enabled plugin. It runs in a separate worker; DOM updates are validated before they are drawn.
- The sandbox exposes no network requests, Telegram account data, chat data, app DOM, session credentials, login codes or passwords. Plugins cannot access the Telegram Web Z page's DOM or JavaScript context.
- The app-specific `TelegramWebZ` API is capability-based. Only a capability explicitly requested by the manifest and granted by the user is exposed. Host handlers check the stored grant again before performing an operation.
- Installed packages and enabled states are stored locally in this browser profile. They are not synced to Telegram or other devices.

## Permission model

A package may declare an optional `manifest.permissions` array. Supported permission IDs are:

- `ui.read`, `ui.modify`, `ui.navigate`
- `messages.read`, `messages.send`, `messages.delete`
- `chats.read`, `chats.manage`, `chats.delete`
- `channels.manage`, `channels.delete`
- `account.read`, `account.settings`

Every requested permission is unchecked by default. The user can grant selected permissions during installation and later revoke or restore them in Settings → Plugins. Grants are stored locally with the installed package. Older installed packages are migrated with no granted permissions.

The host-side helpers `hasPluginPermission` and `requirePluginPermission` are the permission gate for Plugin API handlers. A handler checks its permission again immediately before dispatching an operation. Irreversible operations will also require a separate confirmation at the time of the operation, and Telegram's server-side account rights remain authoritative.

## Connected UI API

The following app capabilities are available only in the installed-plugin runtime.

### Read the current theme

Requires `ui.read`:

```js
// "light" or "dark"; always reflects the latest app theme.
console.log(TelegramWebZ.theme);

// Subscribe to changes. The returned function removes the listener.
const unsubscribe = TelegramWebZ.onThemeChange((theme) => {
  console.log('App theme changed:', theme);
});
```

The theme getter and listener are not exposed unless `ui.read` is granted. The plugin receives only the current color-scheme value, not the app settings object or DOM.

### Change the app theme

Requires `ui.modify` and a direct user tap in the plugin panel:

```js
TelegramWebZ.setTheme('dark');  // or 'light'
```

The host validates the operation and theme value again, then updates the app's shared appearance setting. If the permission is revoked, the plugin runtime restarts without the setter. The `TelegramWebZ` global is not installed in ordinary Telegram bot widgets.

### Open an approved settings section

Requires `ui.navigate` and a direct user tap in the plugin panel:

```js
TelegramWebZ.openSettings('general');
```

The supported keys are `general`, `privacy`, `notifications`, `storage`, `language`, `plugins` and `performance`. Both the sandbox and the app host validate the key against this allowlist. The API cannot open arbitrary internal routes or security-sensitive settings screens.

## API limitations

Only theme reading, theme changes and navigation to the approved settings sections are connected at this stage. Other declared permissions are reserved for later API groups and do not provide functionality until their specific host handlers exist. Plugins never receive the app's internal objects, account data, session credentials, login codes or passwords.

## In-app catalog

The catalog is served from `public/plugin-catalog.json`. Each entry includes display metadata and a same-origin `packageUrl`. The catalog metadata is for discovery only; the package manifest is validated again before installation.

## Installing from a Telegram message

Send a `.tgplugin` file as a document. Tapping the document opens the app's installation dialog. The plugin is not stored or run until the user confirms installation. Newly installed plugins are disabled by default; the optional “Enable immediately after installation” checkbox is an explicit opt-in.

Do not place secrets, API tokens or account credentials in plugin packages. Future plugin APIs will use explicit capabilities and user-granted permissions.
