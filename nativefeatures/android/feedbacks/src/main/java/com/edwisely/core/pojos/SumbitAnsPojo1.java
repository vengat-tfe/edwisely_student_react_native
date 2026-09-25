package com.edwisely.core.pojos;

/**
 * Created by NFCUSER on 28-01-2018.
 */

public class SumbitAnsPojo1 {

    private String id;
    private String ques_option_id;
    private String timetaken;
    private boolean screenShot;
    private long mStartTime;
    private long mEndTime;
    private boolean flagFirstTime = false;

    public boolean isFlagFirstTime() {
        return flagFirstTime;
    }

    public void setFlagFirstTime(boolean flagFirstTime) {
        this.flagFirstTime = flagFirstTime;
    }

    public long getmStartTime() {
        return mStartTime;
    }

    public void setmStartTime(long mStartTime) {
        this.mStartTime = mStartTime;
    }

    public long getmEndTime() {
        return mEndTime;
    }

    public void setmEndTime(long mEndTime) {
        this.mEndTime = mEndTime;
    }

    public String getQues_option_id() {
        return ques_option_id;
    }

    public void setQues_option_id(String ques_option_id) {
        this.ques_option_id = ques_option_id;
    }

    public String getTimetaken() {
        return timetaken;
    }

    public void setTimetaken(String timetaken) {
        this.timetaken = timetaken;
    }

    public boolean isScreenShot() {
        return screenShot;
    }

    public void setScreenShot(boolean screenShot) {
        this.screenShot = screenShot;
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }


    public String getAnsId() {
        return ansId;
    }

    public void setAnsId(String ansId) {
        this.ansId = ansId;
    }

    private String ansId;
}
