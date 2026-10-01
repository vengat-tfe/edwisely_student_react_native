//
//  SurvayContentVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Manoj Gadamsetty on 10/07/19.
//  Copyright © 2019 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit
import NativeFeaturesCommon
// PORT EDIT: `import CoreData` removed — see submitPoll.

class SurvayContentVC: UIViewController,UITableViewDataSource,UITableViewDelegate {
    
    
    var pageIndex: Int = 0
    var questions = [FeedbackQuestion]()
    var feedBackId = 0
    
    var answers = [AnswerSubmitionModel]()
    var paramObject = [String]()
    var paramObjects = [String:String]()
    
    @IBOutlet weak var mCountLabel: UILabel!
    @IBOutlet weak var mQuestionLabel: UILabel!
    @IBOutlet weak var mTableView: UITableView!
    @IBOutlet weak var mSubmitButton: Button!
    
    
    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        NotificationCenter.default.post(name: SurvayPaginationVC.pageNotificationSurvay, object: nil, userInfo:["pageNumber": pageIndex])
        mCountLabel.text = "\(pageIndex+1)/\(questions.count)"
        
        if pageIndex+1 == questions.count{
            self.mSubmitButton.isHidden = false
        }else{
            self.mSubmitButton.isHidden = true
        }
        
    }
    override func viewDidLoad() {
        super.viewDidLoad()
        
        self.mTableView.delegate = self
        self.mTableView.dataSource = self
        
        self.mTableView.rowHeight = 40
        self.mTableView.estimatedRowHeight = UITableView.automaticDimension
        
        mSubmitButton.applyBrandPrimary()

        let data = questions[pageIndex]
        mQuestionLabel.text = data.name
    }
    
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        
        let data = questions[pageIndex]
        return data.feedbackQuestionsOptions!.count
    }
    
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        
        let cell:SurvayTVCell = tableView.dequeueReusableCell(withIdentifier: "SurvayTVCell", for: indexPath) as! SurvayTVCell
        cell.selectionStyle = UITableViewCell.SelectionStyle.none
        
        let data = questions[pageIndex].feedbackQuestionsOptions![indexPath.row]
        cell.mOptionLabel.text = data.name
        
        for ans in 0...answers.count-1{
            let obj = answers[ans]
            if obj.questionId == data.feedbackQuestionId{
                if obj.answerId == data.id{
                    cell.mImageView.isHidden = false
                }else{
                    cell.mImageView.isHidden = true
                }
            }
        }
        // PORT EDIT: was `UIColor(named: appPrimaryColor)` — there is no colour ASSET named
        // "#4E54C8", so it always returned nil and the tick lost its tint. Brand colour now.
        cell.mImageView.tintColor = UIColor(hexString: appPrimaryColor)
        return cell
    }
    
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat
    {
        return UITableView.automaticDimension
    }
    
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        
        self.mTableView.deselectRow(at: indexPath, animated: false)
        let option = questions[pageIndex].feedbackQuestionsOptions![indexPath.row]
        
        let data = [ "pageindex" : pageIndex,
                     "answerId" : option.id,
                     "questionId" : option.feedbackQuestionId,
                     "questionNum" : pageIndex+1
        ]
        NotificationCenter.default.post(name: SurvayPaginationVC.answerChange, object: nil, userInfo:data as [AnyHashable : Any])
        self.mTableView.reloadData()
    }
    
    @IBAction func SubmitButtonAction(_ sender: Any) {
        ProgressView.shared.showProgressView()
        paramObjects.removeAll()
        var unSubmittedAnswers = [Int]()
        for obj in answers{
            if obj.answerId == 0{
                unSubmittedAnswers.append(obj.pageIndex+1)
            }
            paramObjects["\(obj.questionId)"] = "\(obj.answerId)"
        }
        
        if unSubmittedAnswers.count > 0 {
            var temp = ""
            for d in unSubmittedAnswers{
                if temp == "" {
                    temp += "\(d)"
                }else{
                    temp += ",\(d)"
                }
            }
            ProgressView.shared.hideProgressView()
            let actionSheetController: UIAlertController = UIAlertController(title:kAlertEdwisely, message:kFeedbackAnswerALlQuestions, preferredStyle:.alert)
            let okAction: UIAlertAction = UIAlertAction(title:kSubmit, style:.default) { action -> Void in
                self.submitPoll()
            }
            let cancelAction: UIAlertAction = UIAlertAction(title:kCancel, style:.cancel) { action -> Void in
            }
            actionSheetController.view.tintColor = UIColor.init(hexString:appPrimaryColor)
            actionSheetController.addAction(okAction)
            actionSheetController.addAction(cancelAction)
            self.present(actionSheetController, animated:true, completion:nil)
        }
        else{
            self.submitPoll()
        }
        
        // PORT EDIT: Amplitude `Classroom_feedback_submission` event removed.
    }
    
    func submitPoll()
    {
        let jsonData = try! JSONSerialization.data(withJSONObject:paramObjects, options: JSONSerialization.WritingOptions.prettyPrinted)
        let jsonString = NSString(data: jsonData, encoding:String.Encoding.utf8.rawValue)! as String
        let param = ["survey_id": self.feedBackId,
                     "question_answers": jsonString
            ] as [String : Any]
        WebServices.shared.apiPost(serviceName:APIs.collegeTabSubmitFeedBack, parameters:param) { (response) in
            switch(response.result) {
            case .success(_):
                ProgressView.shared.hideProgressView()
                // PORT EDIT: the legacy success path looked this survey up in the host
                // notification list's CoreData store, flipped `submitted`, posted
                // CollegeNotificationsVC.reloadDataNotification — and showed the success
                // alert + popped ONLY from inside that lookup loop. With no local row (always
                // the case here) the student got no confirmation and stayed on the screen.
                // Now: alert, then pop (which dismisses the flow — the pagination VC is its
                // root) and React Native refetches when it closes. Amplitude events removed.
                if let dict = response.result.value as? NSDictionary {
                    if dict["status"] as? Int == 200 {
                        let actionSheetController: UIAlertController = UIAlertController(title:kAlertEdwisely, message:kFeedbackSubmittedSuccesfully, preferredStyle:.alert)
                        let okAction: UIAlertAction = UIAlertAction(title:kOk, style:.default) { action -> Void in
                            self.navigationController?.popViewController(animated: true)
                            NotificationCenter.default.removeObserver(self, name: UIApplication.userDidTakeScreenshotNotification, object: nil)
                        }
                        actionSheetController.addAction(okAction)
                        actionSheetController.view.tintColor = UIColor.init(hexString:appPrimaryColor)
                        self.present(actionSheetController, animated:true, completion:nil)
                    }
                    else{
                        ShowAlertMessage(ErrorMessage:kPleaseTryAgainLater, title:kSomethingWentWrong, view:self)
                    }
                }
                break
            case .failure(_):
                ProgressView.shared.hideProgressView()
                let error = response.result.error as NSError?
                print("error"+(error?.localizedDescription ?? ""))
                ShowAlertMessage(ErrorMessage:kPleaseTryAgainLater, title:kSomethingWentWrong, view:self)
                break
            }
        }
    }
}
