# Rules that ship with the library into the consuming (host) app's R8.
# Firestore + gson (de)serialize the model/pojo classes by reflection — keep them.
-keepclassmembers class com.edwisely.coursereg.Model.** { *; }
-keep class com.edwisely.coursereg.Model.** { *; }
-keep class com.edwisely.coursereg.pojos.** { *; }

# Public entry + RN bridge must survive shrinking (referenced by the host / JS).
-keep class com.edwisely.coursereg.api.** { *; }
-keep class com.edwisely.coursereg.rn.** { *; }
