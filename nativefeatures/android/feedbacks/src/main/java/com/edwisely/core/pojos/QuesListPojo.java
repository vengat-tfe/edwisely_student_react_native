package com.edwisely.core.pojos;

/**
 * Created by NFCUSER on 26-01-2018.
 */

public class QuesListPojo
{
    private String questionnaire_id;

    public String getQuestionnaire_id() {
        return questionnaire_id;
    }

    public void setQuestionnaire_id(String questionnaire_id) {
        this.questionnaire_id = questionnaire_id;
    }

    public String getQuestionnaire_questions_id() {
        return questionnaire_questions_id;
    }

    public void setQuestionnaire_questions_id(String questionnaire_questions_id) {
        this.questionnaire_questions_id = questionnaire_questions_id;
    }

    public QuesQuePojo getQuesQuePojo() {
        return quesQuePojo;
    }

    public void setQuesQuePojo(QuesQuePojo quesQuePojo) {
        this.quesQuePojo = quesQuePojo;
    }

    private String questionnaire_questions_id;
    private QuesQuePojo quesQuePojo;
    private String timelimit;

    public String getTimelimit() {
        return timelimit;
    }

    public void setTimelimit(String timelimit) {
        this.timelimit = timelimit;
    }
}

