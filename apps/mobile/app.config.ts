import { ExpoConfig, ConfigContext } from "expo/config";

const APP_NAME = "iKeen";
const APP_BUNDLE_IDENTIFIER = "com.techforgelee.ikeen";
const APP_CLOUD_ANDROID_PACKAGE = "com.techforgelee.ikeen_cloud";
const APP_CLOUD_IOS_BUNDLE_IDENTIFIER = "com.techforgelee.ikeen.cloud";
const APP_DEV_BUNDLE_IDENTIFIER = "com.techforgelee.ikeen.dev";

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = process.env.APP_ENV;
  const isProd = env === "production";
  const isCloud = env === "cloud" || env === "preview";

  const name = isProd
    ? APP_NAME
    : isCloud
      ? `${APP_NAME} Cloud`
      : `${APP_NAME} (DEV)`;

  const iosBundleIdentifier = isProd
    ? APP_BUNDLE_IDENTIFIER
    : isCloud
      ? APP_CLOUD_IOS_BUNDLE_IDENTIFIER
      : APP_DEV_BUNDLE_IDENTIFIER;

  const androidPackage = isProd
    ? APP_BUNDLE_IDENTIFIER
    : isCloud
      ? APP_CLOUD_ANDROID_PACKAGE
      : APP_DEV_BUNDLE_IDENTIFIER;

  return {
    // 1. Spreads all stable top-level defaults from your app.json
    ...config,

    // 2. Overrides mutable top-level properties dynamically
    name,
    slug: config.slug || "my-app", // Required fallback for Expo tracking containers

    // 3. Deep spreads iOS sub-properties to prevent wiping out app.json entries
    ios: {
      ...config.ios,
      bundleIdentifier: iosBundleIdentifier,
    },

    // 4. Deep spreads Android packages mirror-wise to align your cross-platform variants
    android: {
      ...config.android,
      package: androidPackage,
      googleServicesFile: isProd
        ? process.env.GOOGLE_SERVICES_FILE
        : process.env.GOOGLE_SERVICES_FILE_DEV,
    },
  };
};
