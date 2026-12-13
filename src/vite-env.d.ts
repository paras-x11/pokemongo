/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Address of the admin panel without slashes, e.g. "my-admin-1234". Defaults to "admin". */
  readonly VITE_ADMIN_PATH?: string
  /** The GitHub repository of this site as owner/name. Set by the deploy; worked out from the address otherwise. */
  readonly VITE_GITHUB_REPO?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
