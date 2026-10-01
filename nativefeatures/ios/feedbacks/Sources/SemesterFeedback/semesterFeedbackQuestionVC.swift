//
//  semesterFeedbackQuestionVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 08/02/24.
//  Copyright © 2024 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit
import SteppableSlider
import FittedSheets
import NativeFeaturesCommon

class semesterFeedbackQuestionVC: UIViewController {
    
    @IBOutlet weak var tabelView: UITableView!
    @IBOutlet weak var bsubmit: UIButton!
    @IBOutlet weak var ltitle: UILabel!
    @IBOutlet weak var ldesc: UILabel!
    
    var feedbacks = [Feedback]()
    var feedbackQuestions = [SemesterFeedbackQuestion]()
    var feedback = [SemesterFeedbackData]()
    var feedbackId : Int?
    var ratingScale : Int?
    var questionAnswerd : Bool?
    
    var feedbackOption = [SemesterFeedbackCategory]()
    
    var Index : Int?
    var lastIndex : Bool?
    
    var titleText : String?
    var descText : String?
    
    var getActivityDetails : UPActivityDetailsData?
    
    /// The answer box being typed in — scrolled clear of the keyboard (see keyboard handling).
    weak var activeTextView: UITextView?
    
    override func viewDidLoad() {
        super.viewDidLoad()
        
        ltitle.text = titleText
        bsubmit.applyBrandPrimary()
        bsubmit.titleLabel?.font = UIFont.font(weight: .medium_500, size: 14)
        
        hideKeyboardWhenTappedAround()
        tabelView.delegate = self
        tabelView.dataSource = self
        self.tabelView.register(semesterFeedbackQuestionListTableVC.nib(), forCellReuseIdentifier: semesterFeedbackQuestionListTableVC.identifier)
        
        bsubmit.layer.cornerRadius = 8
        getSemesterFeedback(id: feedbackId)
        
        // PORT EDIT: keep the answer box above the keyboard (see the extension at the end).
        observeKeyboard()
    }
    
    @IBAction func btabSubmit(_ sender: Any) {
        
        for i in 0..<feedbackQuestions.count {
            
            if feedbackQuestions[i].type == 0 ||  feedbackQuestions[i].type == 2 {
                if feedbackQuestions[i].answer ?? 0 > 0 {
                    questionAnswerd = true
                }else{
                    questionAnswerd = false
                    Utils.sharedInstance.showToast("Give all questions feedback!")
                    break
                }
            }else{
                
                if ((feedbackQuestions[i].answerText?.isEmpty) != nil) {
                    questionAnswerd = true
                }else{
                    questionAnswerd = false
                    Utils.sharedInstance.showToast("Give all questions feedback!")
                    break
                }
            }
        }
        
        if questionAnswerd == true{
            submitQuestions()
        }else{}
    }
    
    func submitQuestions(){
        
        feedbacks.removeAll()
        
        var params = [String: Any]()
        var questionAnswers = [Any]()
        
//        for i in 0..<feedbackQuestions.count {
//            if let id = feedbackQuestions[i].id, let answer = feedbackQuestions[i].answer {
//                questionAnswers["\(id)"] = Int(answer)
//            }
//        }
        
        for i in 0..<feedbackQuestions.count {
            
            let type = feedbackQuestions[i].type
            let id = feedbackQuestions[i].id
            let answer = feedbackQuestions[i].answer
            let answerText = feedbackQuestions[i].answerText
            
            if type == 0 {
                params = ["question_id" : id ?? 0 , "question_answer" :answer ?? 0, "type":type ?? 0] as [String : Any]
            }else if type == 1 {
                params = ["question_id" : id ?? 0 , "question_answer" :answerText ?? 0, "type":type ?? 0] as [String : Any]
            }else if type == 2 {
                params = ["question_id" : id ?? 0 , "question_answer" :Int(answer ?? 0), "type":type ?? 0] as [String : Any]
            }
            questionAnswers.append(params)
        }
        
        let jsonString = self.json(from: questionAnswers)
        
        let perameters = [
            "feedback_id": feedbackId ?? 0,
            "question_answers": jsonString ?? ""
        ] as [String : Any]
        
        ProgressView.shared.showProgressView()
        WebServices.shared.apiPost(serviceName: APIs.submitSemesterFeedback, parameters: perameters) { [self] (response) in
            print("response\(response)")
            switch(response.result) {
            case .success(_):
                ProgressView.shared.hideProgressView()
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    // PORT EDIT: `as?` (was `as! Int` — crash on a non-numeric status).
                    if dic?["status"] as? Int == 200 {
                        
                        feedbackQuestions.removeAll()
                        tabelView.reloadData()
                        Utils.sharedInstance.showToast("Successfully submitted feedback!")
                        if STSetupCollege.shared.pointsModuleEnable == 1 {
                            getUPActivityDetails(Id: feedbackId)
                        }
                        
                        // PORT EDIT: `?? []` (was force-unwrapped).
                        let models = self.fetchData(obj: [Feedback].self, inName: kSemesterFeedbacksKey) ?? []
                        
                        for i in 0..<models.count {
                            
                            if feedbackId == models[i].id {
                                let Fback = Feedback(id: models[i].id, title: models[i].title, description: models[i].description, startTime: models[i].startTime, doe: models[i].doe, type: models[i].type, createdAt: models[i].createdAt, modifiedAt: models[i].modifiedAt, submitted: 1)
                                feedbacks.append(Fback)
                            }else{
                                feedbacks.append(models[i])
                            }
                        }
                        
                        self.saveData(feedbacks, inName:kSemesterFeedbacksKey)
                        
                        self.Index = (self.Index ?? 0) + 1
                        
                        if Index ?? 0 > (feedbacks.count - 1) {
                            
                            lastIndex = true
                            Index = 0
                            self.feedbackId = models[self.Index ?? 0].id
                            self.getSemesterFeedback(id: self.feedbackId)
                            
                        }else{
                            self.feedbackId = models[self.Index ?? 0].id
                            self.getSemesterFeedback(id: self.feedbackId)
                        }
                        
                    }else{
                        // PORT EDIT: `as?` + fallback (was `as! String`).
                        ShowAlertMessage(ErrorMessage:dic?["message"] as? String ?? kSomethingWentWrong, title:"Error", view: self)
                    }
                    ProgressView.shared.hideProgressView()
                }
                break
            case .failure(_):
                ProgressView.shared.hideProgressView()
                let error = response.result.error as NSError?
                print("error"+(error?.localizedDescription ?? ""))
                //ShowAlertMessage(ErrorMessage:error?.localizedDescription ?? kSomethingWentWrong, title:kError, view:self)
                break
            }
        }
    }
    
    func getUPActivityDetails(Id: Int?)  {
        
        getActivityDetails = nil
        
        ProgressView.shared.showProgressView()
        
        let perams : [String : Any] = [
            "semester_feedback_id" : Id ?? 0
        ]
        
        WebServices.shared.apiPost(serviceName:APIs.getUPTriggerSemesterFeedback, parameters:perams)
        { [self] (response) in
            switch(response.result) {
            case .success(_):
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    
                    if dic!["status"] as? Int == 200{
                        let getModel = try? JSONDecoder().decode(UPActivityDetails.self, from: response.data!)
                        self.getActivityDetails = getModel?.data
                        
                        // PORT EDIT: the legacy code animated the sheet into the app's TabBarVC.
                        // There is no tab bar here — the flow is a presented navigation
                        // controller — so the sheet is presented modally from it instead
                        // (it stays up while this screen pops back to the list).
                        do {
                            let host: UIViewController = self.navigationController ?? self
                            let storyBoard : UIStoryboard = UIStoryboard(name: "Feedbacks", bundle:nil)
                            let controller = storyBoard.instantiateViewController(withIdentifier: "CongratsBSVC") as! CongratsBSVC
                            controller.getActivityDetails = getActivityDetails
                            var isMultiplier = 0
                            var initiation_points = 0
                            if let points = self.getActivityDetails?.initiation_points, points != 0 {
                                initiation_points = 85
                            }
                            if self.getActivityDetails?.finalPoints ?? 0 > 0 && self.getActivityDetails?.streakValue ?? 0 > 1.0 {
                                isMultiplier = 85
                            }
                            var isFluke = 0
                            if self.getActivityDetails?.flukeDeductionPercent ?? 0 > 0 {
                                isFluke = 44
                            }
                            var bottomBarHeight = self.view.safeAreaInsets.bottom
                            if (self.getActivityDetails?.rank ?? 0) > 0 && (self.getActivityDetails?.rank ?? 0) < 4 {
                                controller.isMedalViewToShow = true
                                isMultiplier = 85
                                bottomBarHeight = bottomBarHeight + 605 + CGFloat(isFluke) + CGFloat(isMultiplier) + CGFloat(initiation_points)
                            }else {
                                controller.isMedalViewToShow = false
                                bottomBarHeight = bottomBarHeight + 500 + CGFloat(isFluke) + CGFloat(isMultiplier) + CGFloat(initiation_points)
                            }
                            let sheet = SheetViewController(
                                controller: controller,
                                sizes: [.fixed(bottomBarHeight)],
                                options: SheetOptions(useInlineMode: false))
                            sheet.cornerRadius = 30
                            sheet.allowPullingPastMaxHeight = false
                            host.present(sheet, animated: true, completion: nil)
                        }
                        
                    }
                }
                ProgressView.shared.hideProgressView()
                break
            case .failure(_):
                let error = response.result.error as NSError?
                print("error"+(error?.localizedDescription ?? ""))
                ProgressView.shared.hideProgressView()
                ShowAlertMessage(ErrorMessage:error?.localizedDescription ?? kSomethingWentWrong, title:kError, view:self)
                break
            }
        }
    }
    
    func json(from object:Any) -> String? {
        guard let data = try? JSONSerialization.data(withJSONObject: object, options: []) else {
            return nil
        }
        return String(data: data, encoding: String.Encoding.utf8)
    }
    
    func saveData<T: Codable>(_ obj : T,inName: String){
        
        let encoder = JSONEncoder()
        if let encoded = try? encoder.encode(obj) {
            let defaults = UserDefaults.standard
            defaults.set(encoded, forKey: inName)
        }
    }
    
    func fetchData<T: Codable>(obj : T.Type,inName: String) -> T?{
        let valueObj : T!
        if let savedData = UserDefaults.standard.object(forKey: inName) as? Data {
            let decoder = JSONDecoder()
            if let loadedPerson = (try? decoder.decode( obj.self , from: savedData)) {
                valueObj = loadedPerson
                return valueObj!
            }
        }
        return nil
    }
    
    @IBAction func bback(_ sender: Any) {
//        if bsubmit.isUserInteractionEnabled == false {
//            ShowAlertMessage(ErrorMessage:"Please submit your feedback", title:"Error", view:self)
//            return
//        }
//        self.navigationController?.popViewController(animated: true)
        ShowAlertMessage(ErrorMessage:"Please answer all the questions", title:"Alert!", view:self)
    }
}

extension semesterFeedbackQuestionVC: UITableViewDelegate, UITableViewDataSource,UITextViewDelegate {
    
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return feedbackQuestions.count
    }
    
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell{
        
        let cell = tableView.dequeueReusableCell(withIdentifier: semesterFeedbackQuestionListTableVC.identifier, for: indexPath) as! semesterFeedbackQuestionListTableVC
        
//        cell.lquestion.text = "\(indexPath.row + 1). \(feedbackQuestions[indexPath.row].name ?? "")"
        
        if let data = feedbackQuestions[indexPath.row].name?.data(using: .utf8),
           let attributedString = try? NSAttributedString(
                data: data,
                options: [
                    .documentType: NSAttributedString.DocumentType.html,
                    .characterEncoding: String.Encoding.utf8.rawValue
                ],
                documentAttributes: nil) {
            
            // Create the index part as a plain attributed string
            let prefix = NSAttributedString(string: "\(indexPath.row + 1). ")
            
            // Combine both into one final attributed string
            let finalText = NSMutableAttributedString(attributedString: prefix)
            finalText.append(attributedString)

            cell.lquestion.attributedText = finalText

        } else {
            cell.lquestion.text = "\(indexPath.row + 1). \(feedbackQuestions[indexPath.row].name ?? "")"
        }
        
        cell.lquestion.font = UIFont.font(weight: .regular_400, size: 16)
        
        cell.tag = indexPath.row
        cell.Slider.tag = indexPath.row
        cell.Slider.addTarget(self, action: #selector(sliderValueChanged(_:)), for: .touchUpInside)
        
        cell.textView.delegate = self
        cell.textView.layer.cornerRadius = 8
        cell.textView.layer.borderWidth = 0.8
        cell.textView.layer.borderColor = UIColor.lightGray.cgColor
        cell.textView.text = feedbackQuestions[indexPath.row].answerText
        
        cell.loptions.text = ""
        
        for i in 0..<(feedbackQuestions[indexPath.row].options?.count ?? 0) {
            
            let text = cell.loptions.text
            if text == "" {
                cell.loptions.text = " ►  \(feedbackQuestions[indexPath.row].options?[i].name ?? "")"
            }else{
                cell.loptions.text = "\(cell.loptions.text ?? "") \n ►  \(feedbackQuestions[indexPath.row].options?[i].name ?? "")"
            }
        }
        
        if feedbackQuestions[indexPath.row].type == 0 {
            
            cell.textView.isHidden = true
            cell.textViewHeight.constant = 0
            cell.radioCollectionView.isHidden = true
            cell.radioCollectionViewHeight.constant = 0
            
            if ratingScale ?? 0 > 5 {
                
                cell.rateView.isHidden = true
                cell.rateViewHeight.constant = 0
                cell.Slider.isHidden = false
                cell.sliderHeight.constant = 35
                cell.lsliderCount.text = " \(Int(feedbackQuestions[indexPath.row].answer ?? 0)) "
                cell.Slider.value = Float(feedbackQuestions[indexPath.row].answer ?? 0)
                cell.Slider.numberOfSteps = (ratingScale ?? 0) + 1
                // PORT EDIT: was a hard-coded crimson (0xCF2852) here and on the stars below —
                // the brand colour now, matching Android's BrandTheme.tintRatingBar / tintSlider.
                cell.Slider.tintColor = UIColor(hexString: appPrimaryColor)
                //            cell.Slider.addTarget(self, action: #selector(sliderValueChanged(_:)), for: .valueChanged)
                
            }else{
                
                cell.lsliderCount.text = ""
                cell.rateView.isHidden = false
                cell.rateViewHeight.constant = 60
                cell.Slider.isHidden = true
                cell.sliderHeight.constant = 0
                
                cell.rateView.tag = indexPath.row
                //            cell.rateView.didFinishTouchingCosmos = didFinishTouchingCosmos
                cell.rateView.settings.totalStars = 5
                cell.rateView.settings.filledColor = UIColor(hexString: appPrimaryColor)
                cell.rateView.settings.emptyBorderColor = UIColor(hexString: appPrimaryColor)
                cell.rateView.settings.emptyBorderWidth = 1.5
                cell.rateView.settings.filledBorderColor = UIColor(hexString: appPrimaryColor)
                cell.rateView.settings.emptyColor = .clear
                cell.rateView.backgroundColor = .clear
                cell.rateView.rating = Double(feedbackQuestions[indexPath.row].answer ?? 0)
            }
        }else if feedbackQuestions[indexPath.row].type == 1{
            
            cell.lsliderCount.text = ""
            cell.textView.isHidden = false
            cell.textViewHeight.constant = 100
            cell.rateView.isHidden = true
            cell.rateViewHeight.constant = 0
            cell.Slider.isHidden = true
            cell.sliderHeight.constant = 0
            cell.radioCollectionView.isHidden = true
            cell.radioCollectionViewHeight.constant = 0
            
        }else if feedbackQuestions[indexPath.row].type == 2{
            
            cell.loptions.text = ""
            cell.radioCollectionView.isHidden = false
            //            cell.radioCollectionViewHeight.constant = 50
            cell.lsliderCount.text = ""
            cell.textView.isHidden = true
            cell.textViewHeight.constant = 0
            cell.rateView.isHidden = true
            cell.rateViewHeight.constant = 0
            cell.Slider.isHidden = true
            cell.sliderHeight.constant = 0
            
            cell.radioCollectionView.register(SemesterFeedbackRadioCollectionVC.nib(), forCellWithReuseIdentifier: SemesterFeedbackRadioCollectionVC.identifier)
            
            cell.radioCollectionView.delegate = self
            cell.radioCollectionView.dataSource = self
            
            cell.radioCollectionView.tag = indexPath.row
            feedbackOption.removeAll()
            feedbackOption = feedbackQuestions[indexPath.row].options ?? []
            cell.radioCollectionView.reloadData()
            
            var totalHeight: CGFloat = 0.0
            cell.radioCollectionViewHeight.constant =  totalHeight
            if feedbackOption.count == 2 {
                
                for index in 0..<feedbackOption.count {
                    let cellHeight = collectionView(cell.radioCollectionView, layout: cell.radioCollectionView.collectionViewLayout, sizeForItemAt: IndexPath(item: index, section: 0)).height
                    totalHeight += cellHeight - 5
                }
                
            }else{
                for index in 0..<feedbackOption.count {
                    let cellHeight = collectionView(cell.radioCollectionView, layout: cell.radioCollectionView.collectionViewLayout, sizeForItemAt: IndexPath(item: index, section: 0)).height
                    totalHeight += cellHeight + 10
                }
            }
            
            cell.radioCollectionViewHeight.constant = totalHeight
        }
        
        cell.indexPath = indexPath
        
        cell.ratingDidChange = { [self] rating, indexPath in
                // Handle rating change, you have access to both rating and indexPath
        
            let questions = feedbackQuestions
            feedbackQuestions.removeAll()
            for i in 0..<questions.count {
                if i == indexPath.row {
                    
                    feedbackQuestions.append(SemesterFeedbackQuestion(categoryID: questions[i].categoryID, categoryName: questions[i].categoryName, id: questions[i].id, name: questions[i].name, options: questions[i].options, type: questions[i].type, answer: rating,answerText: questions[i].answerText))
                    
                }else{
                    feedbackQuestions.append(questions[i])
                }
            }
                print("Rating: \(rating), IndexPath: \(indexPath.row)")
            }
        
        self.buttonEnable()
        
        cell.layoutIfNeeded()
        cell.selectionStyle = .none
        return cell
    }
    
    @objc func sliderValueChanged(_ sender: SteppableSlider) {
        
        let buttonPosition = sender.convert(CGPoint.zero, to:self.tabelView)
        let indexPath = self.tabelView.indexPathForRow(at:buttonPosition)
        
        print(sender.tag) // 0 ~ 3
        print(sender.currentIndex)
        print(indexPath?.row ?? 0)
        
        let questions = feedbackQuestions
        feedbackQuestions.removeAll()
        for i in 0..<questions.count {
            if i == indexPath?.row {
                
                feedbackQuestions.append(SemesterFeedbackQuestion(categoryID: questions[i].categoryID, categoryName: questions[i].categoryName, id: questions[i].id, name: questions[i].name, options: questions[i].options, type: questions[i].type, answer: Double(sender.currentIndex),answerText: questions[i].answerText))
                
            }else{
                feedbackQuestions.append(questions[i])
            }
        }
        self.buttonEnable()
        tabelView.reloadData()
    }
    
    // PORT EDIT: track the active answer box so the keyboard handler can scroll it into view.
    func textViewDidBeginEditing(_ textView: UITextView) {
        activeTextView = textView
        scrollActiveTextViewIntoView()
    }
    
    func textViewDidEndEditing(_ textView: UITextView) {
        if activeTextView === textView { activeTextView = nil }
        let pointInTable = textView.convert(textView.bounds.origin, to: tabelView)
        if let indexPath = tabelView.indexPathForRow(at: pointInTable) {
            print("TextView is at indexPath: \(indexPath)")
            
            let questions = feedbackQuestions
            feedbackQuestions.removeAll()
            for i in 0..<questions.count {
                if i == indexPath.row {
                    
                    feedbackQuestions.append(SemesterFeedbackQuestion(categoryID: questions[i].categoryID, categoryName: questions[i].categoryName, id: questions[i].id, name: questions[i].name, options: questions[i].options, type: questions[i].type, answer: questions[i].answer,answerText: textView.text ?? ""))
                    
                }else{
                    feedbackQuestions.append(questions[i])
                }
            }
            
            self.buttonEnable()
        }
    }
    
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
    
    }
    
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
        return UITableView.automaticDimension
    }
    
    func buttonEnable() {
        
        var isCheck = true

        for i in 0..<feedbackQuestions.count {
            if feedbackQuestions[i].type == 1 {
                if feedbackQuestions[i].answerText?.isEmpty ?? true {
                    isCheck = false
                    break
                }
            } else {
                if feedbackQuestions[i].answer == 0 || feedbackQuestions[i].answer == nil {
                    isCheck = false
                    break
                }
            }
        }
        
        if isCheck == true {
            bsubmit.isUserInteractionEnabled = true
            self.bsubmit.alpha = 1.0
        }else{
            bsubmit.isUserInteractionEnabled = false
            self.bsubmit.alpha = 0.5
        }
        
    }
}

extension semesterFeedbackQuestionVC: UICollectionViewDataSource,UICollectionViewDelegate,UICollectionViewDelegateFlowLayout {
    
    func collectionView(_ collectionView: UICollectionView, numberOfItemsInSection section: Int) -> Int {
        return feedbackOption.count
    }
    
    func collectionView(_ collectionView: UICollectionView, cellForItemAt indexPath: IndexPath) -> UICollectionViewCell {
        let cell = collectionView.dequeueReusableCell(withReuseIdentifier: SemesterFeedbackRadioCollectionVC.identifier, for: indexPath) as! SemesterFeedbackRadioCollectionVC
        
        cell.ltitle.text = feedbackOption[indexPath.row].name
        
        if feedbackOption[indexPath.row].id == feedbackOption[indexPath.row].answer {
            
            cell.bradio.setImage(UIImage(named: "radio_button_checked"), for: .normal)
            cell.bradio.tintColor = UIColor(hexString: appPrimaryColor)
            
        }else{
            
            cell.bradio.setImage(UIImage(named: "radio_button_unchecked"), for: .normal)
            cell.bradio.tintColor = .darkGray
        }
        
        cell.buttonAction = { [self] in
            
            print("tableview index path: \(collectionView.tag)")
            print("Collectionview index path: \(indexPath.row)")
            
            let questions = feedbackQuestions
            let questionsOption = feedbackQuestions[collectionView.tag].options
            feedbackQuestions.removeAll()
            var feedbackOptions = [SemesterFeedbackCategory]()
            feedbackOption.removeAll()
            var optionId : Int?
            
            for q in 0..<(questionsOption?.count ?? 0) {
                if q == indexPath.row {
                    feedbackOptions.append(SemesterFeedbackCategory(id: questionsOption?[q].id, name: questionsOption?[q].name, answer: questionsOption?[q].id))
                    optionId = questionsOption?[q].id
                }else{
                    feedbackOptions.append(SemesterFeedbackCategory(id: questionsOption?[q].id, name: questionsOption?[q].name, answer: 0))
                }
            }
            
            feedbackOption = feedbackOptions
            
            for i in 0..<questions.count {
                if i == collectionView.tag {
                    
                    feedbackQuestions.append(SemesterFeedbackQuestion(categoryID: questions[i].categoryID, categoryName: questions[i].categoryName, id: questions[i].id, name: questions[i].name, options: feedbackOptions, type: questions[i].type, answer: Double(optionId ?? 0),answerText: questions[i].answerText))
                    
                }else{
                    feedbackQuestions.append(questions[i])
                }
            }
            
            self.buttonEnable()
            collectionView.reloadData()
//            tabelView.reloadData()
        }
        
        return cell
        
    }
    
    func collectionView(_ collectionView: UICollectionView, layout collectionViewLayout: UICollectionViewLayout, sizeForItemAt indexPath: IndexPath) -> CGSize {
        
        if feedbackOption.count == 2 {
            
            let label = UILabel(frame: CGRect(x: 0, y: 0, width: ((self.tabelView?.frame.size.width ?? 0) / 2) - 20, height: .zero))
            label.numberOfLines = 0
            label.font = UIFont.systemFont(ofSize: 15)
            label.text = feedbackOption[indexPath.row].name
            label.sizeToFit()
            
            return CGSize(width: (collectionView.frame.size.width / 2) - 15 , height: (label.frame.size.height + 20))
            
        }else{
            
            let label = UILabel(frame: CGRect(x: 0, y: 0, width: ((self.tabelView?.frame.size.width ?? 0) - 20), height: .zero))
            label.numberOfLines = 0
            label.font = UIFont.systemFont(ofSize: 15)
            label.text = feedbackOption[indexPath.row].name
            label.sizeToFit()
            
            return CGSize(width: (collectionView.frame.size.width) - 15 , height: (label.frame.size.height + 20))
            
        }
        
    }
    
}

extension semesterFeedbackQuestionVC{
    
    func getSemesterFeedback(id : Int?) {
        
        if Index ?? 0 == (feedbacks.count - 1) {
            self.bsubmit.setTitle("Submit", for: .normal)
        }else {
            self.bsubmit.setTitle("Next", for: .normal)
        }
        
        let perameters = [
            "feedback_id": id ?? 0
        ]
        
        WebServices.shared.apiGet(serviceName:APIs.getSemesterFeedback, parameters:perameters) { [self] (response) in
            print("response\(response)")
            switch(response.result) {
            case .success(_):
                ProgressView.shared.hideProgressView()
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    if dic?["status"] as? Int == 200{
                        let dataModel = try? JSONDecoder().decode(SemesterFeedback.self, from:response.data!)
                        
                        // PORT EDIT: `?? 0` — a nil `data` compared `!= 0` as true and then
                        // crashed on `self.feedback[0]`.
                        if (dataModel?.data?.count ?? 0) != 0 {
                            self.feedback = dataModel?.data ?? []
                            
                            if self.feedback[0].submitted == 0 {
                                self.ldesc.text = dataModel?.data?[0].name
                                self.ratingScale = self.feedback[0].ratingScale
                                if self.feedback[0].feedbackQuestions?.count != 0 {
                                    self.feedbackQuestions = self.feedback[0].feedbackQuestions ?? []
                                    self.tabelView.reloadData()
                                }
                            }else{
                                
                                let models = self.fetchData(obj: [Feedback].self, inName: kSemesterFeedbacksKey) ?? []
                                
                                if self.lastIndex == true {
                                    if self.Index == models.count - 1 {
                                        
                                        self.navigationController?.popViewController(animated: true)
                                    }else{
                                        self.Index = (self.Index ?? 0) + 1
                                        self.feedbackId = models[self.Index ?? 0].id
                                        self.getSemesterFeedback(id: self.feedbackId)
                                    }
                                }else{
                                    self.Index = (self.Index ?? 0) + 1
                                    
                                    if Index ?? 0 > (feedbacks.count - 1) {
                                        
                                        if self.lastIndex == true {
                                            self.navigationController?.popViewController(animated: true)
                                        }else{
                                            lastIndex = true
                                            Index = 0
                                            self.feedbackId = models[self.Index ?? 0].id
                                            self.getSemesterFeedback(id: self.feedbackId)
                                        }
                                    }else{
                                        self.feedbackId = models[self.Index ?? 0].id
                                        self.getSemesterFeedback(id: self.feedbackId)
                                    }
                                    
                                }
                            }
                        }
                    }else{
                        ShowAlertMessage(ErrorMessage:dic?["message"] as? String ?? kSomethingWentWrong, title:"Error", view:self)
                    }
                }
                break
            case .failure(_):
                let error = response.result.error as NSError?
                print("error"+(error?.localizedDescription ?? ""))
                ShowAlertMessage(ErrorMessage:error?.localizedDescription ?? kSomethingWentWrong, title:kError, view:self)
                break
            }
        }
    }
}

// MARK: - Keyboard avoidance
//
// PORT EDIT: the legacy app enabled IQKeyboardManager globally (AppDelegate:123), which
// silently lifted the text-answer box (type-1 questions) above the keyboard. This port
// doesn't ship it — it is app-wide and would also change every React Native screen — so
// the screen does it itself: inset the table by however much of it the keyboard covers,
// then scroll the active answer box into view. Same on every iPhone size.

extension semesterFeedbackQuestionVC {

    func observeKeyboard() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(keyboardWillChangeFrame(_:)),
                           name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
        center.addObserver(self, selector: #selector(keyboardWillHide(_:)),
                           name: UIResponder.keyboardWillHideNotification, object: nil)
    }

    @objc func keyboardWillChangeFrame(_ note: Notification) {
        guard let endFrame = (note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
        else { return }
        // How much of the table the keyboard covers, in this view's coordinates.
        let keyboardInView = view.convert(endFrame, from: nil)
        let overlap = max(0, tabelView.frame.maxY - keyboardInView.minY)
        setTableBottomInset(overlap, note: note)
        scrollActiveTextViewIntoView()
    }

    @objc func keyboardWillHide(_ note: Notification) {
        setTableBottomInset(0, note: note)
    }

    private func setTableBottomInset(_ inset: CGFloat, note: Notification) {
        let duration = (note.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double) ?? 0.25
        UIView.animate(withDuration: duration) {
            self.tabelView.contentInset.bottom = inset
            self.tabelView.verticalScrollIndicatorInsets.bottom = inset
        }
    }

    func scrollActiveTextViewIntoView() {
        guard let textView = activeTextView else { return }
        // A little breathing room below the box so its border isn't flush with the keyboard.
        let rect = textView.convert(textView.bounds, to: tabelView).insetBy(dx: 0, dy: -16)
        tabelView.scrollRectToVisible(rect, animated: true)
    }
}
