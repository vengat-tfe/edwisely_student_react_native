package com.edwisely.core.utils;

/**
 * No-op analytics stubs. The host app owns real analytics (Amplitude/Heap); the module only
 * needs these entry points to compile unchanged. Wire real analytics here later if desired.
 */
public class AmplitudeUtils {

    public static void setClassroomFeedbackOpenEvent(String feedbackId, String ownerId,
                                                     String questionCount) {
        // no-op
    }

    public static void setClassroomFeedbackSubmitEvent(String feedbackId, String ownerId,
                                                       String questionCount) {
        // no-op
    }

    public static void setClassroomFeedbackSubmitFailedEvent(String feedbackId, String ownerId,
                                                             String questionCount, String failsReason) {
        // no-op
    }
}
