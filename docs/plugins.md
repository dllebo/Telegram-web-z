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
    "icon": "🧩"
  },
  "source": "document.body.textContent = 'Hello from the plugin';"
}
```

## Current runtime

- The manifest ID must contain 2–64 lowercase letters, digits, dots, underscores or hyphens.
- Package size is limited to 64 KB; JavaScript source is limited to 28 KB.
- An optional icon can be an emoji/text symbol or an embedded PNG, JPEG or WebP data URI. Remote icon URLs are not accepted.
- Plugin JavaScript runs in the app's existing QuickJS widget sandbox only after the user installs the package and opens an enabled plugin. It runs in a separate worker; DOM updates are validated before they are drawn.
- The sandbox exposes no network requests, Telegram account data, chat data, app actions, clipboard or wallet APIs. Plugins cannot access the Telegram Web Z page's DOM or JavaScript context.
- The current API is intentionally UI-only: a plugin can build its own panel, but cannot read chats, send messages, change account settings or modify the application interface.
- Installed packages and enabled states are stored locally in this browser profile. They are not synced to Telegram or other devices.

## Permission model

A package may declare an optional `manifest.permissions` array. Supported permission IDs are:

- `ui.read`, `ui.modify`
- `messages.read`, `messages.send`, `messages.delete`
- `chats.read`, `chats.manage`, `chats.delete`
- `channels.manage`, `channels.delete`
- `account.read`, `account.settings`

Every requested permission is unchecked by default. The user can grant selected permissions during installation and later revoke or restore them in Settings → Plugins. Grants are stored locally with the installed package. Older installed packages are migrated with no granted permissions.

The host-side helpers `hasPluginPermission` and `requirePluginPermission` are the permission gate for future Plugin API handlers. A handler must check its permission before dispatching an operation. Irreversible operations must also request a separate confirmation at the time of the operation, and Telegram's server-side account rights remain authoritative.

**Current limitation:** this change adds the permission manifest, grant storage and user controls. The QuickJS widget sandbox still exposes no Telegram chat or account actions, and these grants are not passed into plugin JavaScript yet. The next API layer will add narrowly scoped methods one group at a time; it will not expose the app's internal objects, session credentials, login codes or passwords.

## In-app catalog

The catalog is served from `public/plugin-catalog.json`. Each entry includes display metadata and a same-origin `packageUrl`. The catalog metadata is for discovery only; the package manifest is validated again before installation.

## Installing from a Telegram message

Send a `.tgplugin` file as a document. Tapping the document opens the app's installation dialog. The plugin is not stored or run until the user confirms installation. Newly installed plugins are disabled by default; the optional “Enable immediately after installation” checkbox is an explicit opt-in.

Do not place secrets, API tokens or account credentials in plugin packages. Future plugin APIs will use explicit capabilities and user-granted permissions.
