# Rules shipped with the feedback library into the consuming (host) app's R8.
-keep class com.edwisely.feedback.api.** { *; }
-keep class com.edwisely.feedback.rn.** { *; }
-keepclassmembers class com.edwisely.feedback.pojos.** { *; }
# Bundled shared core (question/answer pojos are (de)serialized by gson/reflection).
-keep class com.edwisely.core.pojos.** { *; }
-keepclassmembers class com.edwisely.core.pojos.** { *; }
