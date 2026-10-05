package com.edwisely.feedback.pojos;

import com.google.gson.annotations.SerializedName;

public class SemesterFeedbackListModel{

	@SerializedName("start_time")
	private String startTime;

	@SerializedName("submitted")
	private int submitted;

	@SerializedName("description")
	private String description;

	@SerializedName("created_at")
	private String createdAt;

	@SerializedName("id")
	private int id;

	@SerializedName("doe")
	private String doe;

	@SerializedName("title")
	private String title;

	@SerializedName("type")
	private String type;

	@SerializedName("modified_at")
	private String modifiedAt;

	public void setStartTime(String startTime){
		this.startTime = startTime;
	}

	public String getStartTime(){
		return startTime;
	}

	public void setSubmitted(int submitted){
		this.submitted = submitted;
	}

	public int getSubmitted(){
		return submitted;
	}

	public void setDescription(String description){
		this.description = description;
	}

	public String getDescription(){
		return description;
	}

	public void setCreatedAt(String createdAt){
		this.createdAt = createdAt;
	}

	public String getCreatedAt(){
		return createdAt;
	}

	public void setId(int id){
		this.id = id;
	}

	public int getId(){
		return id;
	}

	public void setDoe(String doe){
		this.doe = doe;
	}

	public String getDoe(){
		return doe;
	}

	public void setTitle(String title){
		this.title = title;
	}

	public String getTitle(){
		return title;
	}

	public void setType(String type){
		this.type = type;
	}

	public String getType(){
		return type;
	}

	public void setModifiedAt(String modifiedAt){
		this.modifiedAt = modifiedAt;
	}

	public String getModifiedAt(){
		return modifiedAt;
	}

	@Override
 	public String toString(){
		return 
			"SemesterFeedbackListModel{" + 
			"start_time = '" + startTime + '\'' + 
			",submitted = '" + submitted + '\'' + 
			",description = '" + description + '\'' + 
			",created_at = '" + createdAt + '\'' + 
			",id = '" + id + '\'' + 
			",doe = '" + doe + '\'' + 
			",title = '" + title + '\'' + 
			",type = '" + type + '\'' + 
			",modified_at = '" + modifiedAt + '\'' + 
			"}";
		}
}