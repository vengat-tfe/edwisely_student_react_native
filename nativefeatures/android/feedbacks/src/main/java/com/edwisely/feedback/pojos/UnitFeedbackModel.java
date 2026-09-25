package com.edwisely.feedback.pojos;

import androidx.annotation.NonNull;

import com.google.gson.annotations.SerializedName;

import java.util.List;

public class UnitFeedbackModel {

    @SerializedName("submitted_feedback")
    private String submittedFeedback;

    @SerializedName("faculty_name")
    private String facultyName;

    @SerializedName("start_time")
    private String startTime;

    @SerializedName("feedback_name")
    private String feedbackName;

    @SerializedName("college_account_id")
    private int collegeAccountId;

    @SerializedName("questions")
    private List<UnitFeedbackQuestionItem> questions;

    @SerializedName("feedback_id")
    private int feedbackId;

    @SerializedName("doe")
    private String doe;

    private boolean canPostFeedback;

    public void setSubmittedFeedback(String submittedFeedback) {
        this.submittedFeedback = submittedFeedback;
    }

    public String getSubmittedFeedback() {
        return submittedFeedback;
    }

    public void setFacultyName(String facultyName) {
        this.facultyName = facultyName;
    }

    public String getFacultyName() {
        return facultyName;
    }

    public void setStartTime(String startTime) {
        this.startTime = startTime;
    }

    public String getStartTime() {
        return startTime;
    }

    public void setFeedbackName(String feedbackName) {
        this.feedbackName = feedbackName;
    }

    public String getFeedbackName() {
        return feedbackName;
    }

    public void setCollegeAccountId(int collegeAccountId) {
        this.collegeAccountId = collegeAccountId;
    }

    public int getCollegeAccountId() {
        return collegeAccountId;
    }

    public void setQuestions(List<UnitFeedbackQuestionItem> questions) {
        this.questions = questions;
    }

    public List<UnitFeedbackQuestionItem> getQuestions() {
        return questions;
    }

    public void setFeedbackId(int feedbackId) {
        this.feedbackId = feedbackId;
    }

    public int getFeedbackId() {
        return feedbackId;
    }

    public void setDoe(String doe) {
        this.doe = doe;
    }

    public String getDoe() {
        return doe;
    }

    public boolean isCanPostFeedback() {
        return canPostFeedback;
    }

    public void setCanPostFeedback(boolean canPostFeedback) {
        this.canPostFeedback = canPostFeedback;
    }

    @NonNull
	@Override
    public String toString() {
        return
                "UnitFeedbackModel{" +
                        "submitted_feedback = '" + submittedFeedback + '\'' +
                        ",faculty_name = '" + facultyName + '\'' +
                        ",start_time = '" + startTime + '\'' +
                        ",feedback_name = '" + feedbackName + '\'' +
                        ",college_account_id = '" + collegeAccountId + '\'' +
                        ",questions = '" + questions + '\'' +
                        ",feedback_id = '" + feedbackId + '\'' +
                        ",doe = '" + doe + '\'' +
                        ",canPostFeedback = '" + canPostFeedback + '\'' +
                        "}";
    }
}