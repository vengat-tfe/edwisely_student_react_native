package com.edwisely.feedback.pojos;

import com.google.gson.annotations.SerializedName;

public class UnitFeedbackQuestionItem {

	@SerializedName("question")
	private String question;

	@SerializedName("submission_count")
	private int submissionCount;

	@SerializedName("id")
	private int id;

	@SerializedName("value")
	private Object value;

	@SerializedName("max_scale")
	private int maxScale;

	public void setQuestion(String question){
		this.question = question;
	}

	public String getQuestion(){
		return question;
	}

	public void setSubmissionCount(int submissionCount){
		this.submissionCount = submissionCount;
	}

	public int getSubmissionCount(){
		return submissionCount;
	}

	public void setId(int id){
		this.id = id;
	}

	public int getId(){
		return id;
	}

	public void setValue(Object value){
		this.value = value;
	}

	public Object getValue(){
		return value;
	}

	public void setMaxScale(int maxScale){
		this.maxScale = maxScale;
	}

	public int getMaxScale(){
		return maxScale;
	}

	@Override
 	public String toString(){
		return 
			"QuestionsItem{" + 
			"question = '" + question + '\'' + 
			",submission_count = '" + submissionCount + '\'' + 
			",id = '" + id + '\'' + 
			",value = '" + value + '\'' + 
			",max_scale = '" + maxScale + '\'' + 
			"}";
		}
}