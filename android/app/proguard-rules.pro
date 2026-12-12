# R8 rules for the release build (debug builds are not minified).
# Capacitor loads plugins and the JavaScript bridge by reflection, so these must survive shrinking.

# Capacitor core, bridge and plugin base classes
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-dontwarn com.getcapacitor.**

# Cordova compatibility layer shipped with Capacitor
-keep class org.apache.cordova.** { *; }
-dontwarn org.apache.cordova.**

# Anything annotated as a plugin or exposed to the WebView
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod

# Capacitor plugin packages used by Leftly (app, browser, filesystem, preferences, share)
-keep class com.capacitorjs.plugins.** { *; }
-dontwarn com.capacitorjs.plugins.**

# The app's own activity
-keep class com.leftly.app.** { *; }

# Keep readable stack traces in Play Console crash reports
-keepattributes SourceFile, LineNumberTable
-renamesourcefileattribute SourceFile
