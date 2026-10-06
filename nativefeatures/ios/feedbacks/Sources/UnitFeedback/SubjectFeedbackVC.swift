//
//  SubjectFeedbackVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 09/10/23.
//  Copyright © 2023 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit
import Cosmos
import Lottie
import FittedSheets
import NativeFeaturesCommon

class SubjectFeedbackVC: UIViewController {
    
    @IBOutlet weak var tabelView: UITableView!
//    @IBOutlet weak var collectionView : UICollectionView!
//    @IBOutlet weak var collectionViewHeight : NSLayoutConstraint!
    @IBOutlet weak var lsubject : UILabel!
    @IBOutlet weak var lfaculty : UILabel!
//    @IBOutlet weak var pageControl : UIPageControl!
    @IBOutlet weak var ldesc : UILabel!
    @IBOutlet weak var iinfo : UIImageView!
    @IBOutlet var thanksView: UIView!
    @IBOutlet var thanksAnimateView: LottieAnimationView!
    
    var feedBackId : Int?
    var facultyfeedbackQuestions = [FacultyfeedbackQuestion]()
    var feedbackValidate : Bool?
    var subjectName : String?
    var facultyName : String?
    var viewFeedbackPage : Bool?
    
    // PORT EDIT: the legacy VC also created `let window = UIWindow(frame:)` here — never
    // used, and a scene-less window per screen instance. Removed.
    let screenSize: CGRect = UIScreen.main.bounds
    
    var getActivityDetails : UPActivityDetailsData?
    
    var isSubmit = false
    
    override func viewDidLoad() {
        super.viewDidLoad()
        
//        self.collectionView.dataSource = self
//        self.collectionView.delegate = self
//        collectionView.register(FeedbackCollectionVC.nib(), forCellWithReuseIdentifier: FeedbackCollectionVC.identifier)
        
        tabelView.delegate = self
        tabelView.dataSource = self
        self.tabelView.register(semesterFeedbackQuestionListTableVC.nib(), forCellReuseIdentifier: semesterFeedbackQuestionListTableVC.identifier)
        
//        containerView.frame = window.frame
//        containerView.center = window.center
//        containerView.backgroundColor = .black.withAlphaComponent(0.7)
        
        if viewFeedbackPage == true {
            
            lsubject.text = subjectName
            lfaculty.text = ""
            ldesc.isHidden = true
            iinfo.isHidden = true
            Animate()
            
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) { [self] in
                ldesc.isHidden = false
                iinfo.isHidden = false
                thanksView.isHidden = true
                lsubject.text = subjectName
                lfaculty.text = "By \(facultyName ?? "")"
                getfeedBack()
                
            }
            
        }else{
            thanksView.isHidden = true
            ldesc.isHidden = false
            iinfo.isHidden = false
            lsubject.text = subjectName
            lfaculty.text = "By \(facultyName ?? "")"
            getfeedBack()
            
        }
        
//        lsubject.text = subjectName
//        lfaculty.text = "By \(facultyName ?? "")"
//        getfeedBack()
        
//        collectionViewHeight.constant = 421
        
//        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [self] in
//            self.view.layer.addGradienBorder(colors: [UIColor(rgb: 0xFDF3C2),UIColor(rgb: 0xFBD2DC)])
//        }
    }
    
    func Animate(){
        
        thanksView.isHidden = false
        self.thanksAnimateView!.contentMode = .scaleAspectFit
        self.thanksAnimateView!.loopMode = .repeat(3)
        self.thanksAnimateView!.animationSpeed = 1.0
        self.thanksAnimateView!.play()
        
    }
    
    @IBAction func bback(_ sender: Any) {
        
        // PORT EDIT: the legacy code fired getUPActivityDetails and then popped at once,
        // so the Congrats sheet was later presented from a VC no longer on screen and
        // UIKit dropped it. Capture the navigation controller (it stays up — the list is
        // underneath) and present the sheet from THAT once the call returns.
        let presenter = self.navigationController
        if isSubmit == true {
            if STSetupCollege.shared.pointsModuleEnable == 1 {
                
                let allSubmitted = facultyfeedbackQuestions.allSatisfy { ($0.submissionCount ?? 0) >= 1 }
                    if allSubmitted {
                        self.getUPActivityDetails(Id: feedBackId, presenter: presenter)
                    }
            }
        }
        self.navigationController?.popViewController(animated: true)
    }
}

//extension SubjectFeedbackVC : UICollectionViewDataSource,UICollectionViewDelegate,UICollectionViewDelegateFlowLayout,FeedbackCellDelegate {
//    
//    func FeedbackRefresh(questions: [FacultyfeedbackQuestion]) {
//        
//        facultyfeedbackQuestions = questions
////        collectionView.reloadData()
//        
//    }
//    
//    func collectionView(_ collectionView: UICollectionView, numberOfItemsInSection section: Int) -> Int {
//        return facultyfeedbackQuestions.count
//    }
//    
//    func collectionView(_ collectionView: UICollectionView, cellForItemAt indexPath: IndexPath) -> UICollectionViewCell {
//        
//        let cell = collectionView.dequeueReusableCell(withReuseIdentifier: FeedbackCollectionVC.identifier, for: indexPath) as! FeedbackCollectionVC
//        
//        cell.ltitle.text = facultyfeedbackQuestions[indexPath.row].question?.capitalized
//        cell.tag = indexPath.row
//        cell.rateView.tag = indexPath.row
//        cell.facultyfeedbackQuestions = facultyfeedbackQuestions
//        cell.delegate = self
//        cell.rateView.didFinishTouchingCosmos = didFinishTouchingCosmos
//        
//        if viewFeedbackPage == true {
//            
//            cell.bsubmit.isUserInteractionEnabled = false
//            cell.rateView.isUserInteractionEnabled = false
//            cell.bsubmit.isHidden = true
//            
//        }else{
//            cell.bsubmit.isUserInteractionEnabled = true
//            if facultyfeedbackQuestions[indexPath.row].submissionCount ?? 0 >= 2 {
//                cell.bsubmit.isHidden = true
//                cell.rateView.isUserInteractionEnabled = false
//            }else{
//                cell.bsubmit.isHidden = false
//                cell.rateView.isUserInteractionEnabled = true
//            }
//        }
//        
//        cell.rateView.settings.totalStars = facultyfeedbackQuestions[indexPath.row].maxScale ?? 0
//        cell.rateView.settings.filledColor = UIColor(hexString: appPrimaryColor)
//        cell.rateView.settings.emptyBorderColor = UIColor(hexString: appPrimaryColor)
//        cell.rateView.settings.emptyBorderWidth = 1.5
//        cell.rateView.settings.filledBorderColor = UIColor(hexString: appPrimaryColor)
//        cell.rateView.settings.emptyColor = .clear
//        cell.rateView.backgroundColor = .clear
//        cell.rateView.rating = facultyfeedbackQuestions[indexPath.row].rating ?? 0
//        cell.bsubmit.addTarget(self, action:#selector(self.submitbutton), for: .touchUpInside)
//        
////        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [self] in
////            cell.mainView.layer.addGradienBorder(colors: [UIColor(rgb: 0xFDF3C2),UIColor(rgb: 0xFBD2DC)])
////        }
//        
////        cell.mainView.layer.cornerRadius = 12
////        cell.mainView.layer.borderColor = UIColor(rgb: 0xFBD2DC).cgColor
////        cell.mainView.layer.borderWidth = 1
//        
//        cell.layoutIfNeeded()
//        
//        return cell
//    }
//    
//    private func didFinishTouchingCosmos(_ rating: Double) {
//        
//        if let selectedIndexPath = collectionView.indexPathsForSelectedItems?.first {
//            if let cell = collectionView.cellForItem(at: selectedIndexPath) {
//                let tag = cell.tag
//                print("Tag of cell at index \(selectedIndexPath.item) is \(tag)")
//                
//                let questions = facultyfeedbackQuestions
//                facultyfeedbackQuestions.removeAll()
//                for i in 0..<questions.count {
//                    if i == tag {
//                        
//                        facultyfeedbackQuestions.append(FacultyfeedbackQuestion(id: questions[i].id, question: questions[i].question, maxScale: questions[i].maxScale, submissionCount: questions[i].submissionCount, value: questions[i].value, rating: rating))
//                        
//                    }else{
//                        facultyfeedbackQuestions.append(questions[i])
//                    }
//                }
//            }
//        }
//    }
//    
//    @objc func submitbutton(_ sender: UIButton) {
//        
//        let buttonPosition:CGPoint = sender.convert(CGPoint.zero, to:self.collectionView)
//        let indexPath = self.collectionView.indexPathForItem(at: buttonPosition)
//        
//        if facultyfeedbackQuestions[indexPath?.row ?? 0].rating == 0 || facultyfeedbackQuestions[indexPath?.row ?? 0].rating == nil {
//            
//            Utils.sharedInstance.showToast("Please give your rating!")
//            
//        }else{
//            submitfeedBack(feedback_id: feedBackId, answer: facultyfeedbackQuestions[indexPath?.row ?? 0].rating, question_id: facultyfeedbackQuestions[indexPath?.row ?? 0].id)
//        }
//    }
//    
//    func collectionView(_ collectionView: UICollectionView, layout
//                        collectionViewLayout: UICollectionViewLayout,
//                        minimumLineSpacingForSectionAt section: Int) -> CGFloat {
//        return 0
//    }
//    
//    func collectionView(_ collectionView: UICollectionView, layout collectionViewLayout: UICollectionViewLayout, minimumInteritemSpacingForSectionAt section: Int) -> CGFloat {
//        return 0
//    }
//    
//    func collectionView(_ collectionView: UICollectionView, layout collectionViewLayout: UICollectionViewLayout,sizeForItemAt indexPath: IndexPath) -> CGSize {
//        
//        return CGSize(width: (screenSize.width - 70), height: collectionView.frame.size.height - 50)
//        
//    }
//    
//    func scrollViewDidEndDecelerating(_ scrollView: UIScrollView) {
//            let currentPage = Int(scrollView.contentOffset.x / scrollView.bounds.width)
//            pageControl.currentPage = currentPage
//    }
//    
//    func collectionView(_ collectionView: UICollectionView, didSelectItemAt indexPath: IndexPath) {
//        
//    }
//}

extension SubjectFeedbackVC: UITableViewDelegate, UITableViewDataSource,UITextViewDelegate {
    
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return facultyfeedbackQuestions.count
    }
    
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell{
        
        let cell = tableView.dequeueReusableCell(withIdentifier: semesterFeedbackQuestionListTableVC.identifier, for: indexPath) as! semesterFeedbackQuestionListTableVC
        
        cell.lquestion.text = "\(indexPath.row + 1). \(facultyfeedbackQuestions[indexPath.row].question?.capitalized ?? "")"
        cell.indexPath = indexPath
        
        cell.textView.isHidden = true
        cell.textViewHeight.constant = 0
        cell.radioCollectionView.isHidden = true
        cell.radioCollectionViewHeight.constant = 0
        cell.lsliderCount.text = ""
        cell.rateView.isHidden = false
        cell.rateViewHeight.constant = 60
        cell.Slider.isHidden = true
        cell.sliderHeight.constant = 0
        
        cell.rateView.tag = indexPath.row
        cell.rateView.settings.totalStars = facultyfeedbackQuestions[indexPath.row].maxScale ?? 0
        // PORT EDIT: was a hard-coded crimson (0xCF2852). The stars read as the app's own
        // colour now — same change as Android's BrandTheme.tintRatingBar.
        cell.rateView.settings.filledColor = UIColor(hexString: appPrimaryColor)
        cell.rateView.settings.emptyBorderColor = UIColor(hexString: appPrimaryColor)
        cell.rateView.settings.emptyBorderWidth = 1.5
        cell.rateView.settings.filledBorderColor = UIColor(hexString: appPrimaryColor)
        cell.rateView.settings.emptyColor = .clear
        cell.rateView.backgroundColor = .clear
        cell.rateView.rating = facultyfeedbackQuestions[indexPath.row].rating ?? 0
        
        if viewFeedbackPage == true {
            
//            cell.bsubmit.isUserInteractionEnabled = false
            cell.rateView.isUserInteractionEnabled = false
//            cell.bsubmit.isHidden = true
//            cell.bsubmit_height.constant = 0
            
        }else{
//            cell.bsubmit.isUserInteractionEnabled = true
            if facultyfeedbackQuestions[indexPath.row].submissionCount ?? 0 >= 2 {
//                cell.bsubmit.isHidden = true
//                cell.bsubmit_height.constant = 0
                cell.rateView.isUserInteractionEnabled = false
            }else{
//                cell.bsubmit.isHidden = false
//                cell.bsubmit_height.constant = 35
                cell.rateView.isUserInteractionEnabled = true
            }
        }
        
//        cell.bsubmit.addTarget(self, action:#selector(self.submitbutton), for: .touchUpInside)
        
        cell.ratingDidChange = { [self] rating, indexPath in
        
            if facultyfeedbackQuestions[indexPath.row].rating == 0 || facultyfeedbackQuestions[indexPath.row].rating == nil {
                
//                let questions = facultyfeedbackQuestions
//                facultyfeedbackQuestions.removeAll()
//                for i in 0..<questions.count {
//                    if i == indexPath.row {
//                        
//                        facultyfeedbackQuestions.append(FacultyfeedbackQuestion(id: questions[i].id, question: questions[i].question, maxScale: questions[i].maxScale, submissionCount: questions[i].submissionCount, value: questions[i].value, rating: rating))
//                        
//                    }else{
//                        facultyfeedbackQuestions.append(questions[i])
//                    }
//                }
                
                submitfeedBack(feedback_id: feedBackId, answer: rating, question_id: facultyfeedbackQuestions[indexPath.row].id,submitCount: facultyfeedbackQuestions[indexPath.row].submissionCount)
                
            }else{
                
                if facultyfeedbackQuestions[indexPath.row].rating == rating {
                    
                }else{
                    
//                    let questions = facultyfeedbackQuestions
//                    facultyfeedbackQuestions.removeAll()
//                    for i in 0..<questions.count {
//                        if i == indexPath.row {
//                            
//                            facultyfeedbackQuestions.append(FacultyfeedbackQuestion(id: questions[i].id, question: questions[i].question, maxScale: questions[i].maxScale, submissionCount: questions[i].submissionCount, value: questions[i].value, rating: rating))
//                            
//                        }else{
//                            facultyfeedbackQuestions.append(questions[i])
//                        }
//                    }
                    
                    submitfeedBack(feedback_id: feedBackId, answer: rating, question_id: facultyfeedbackQuestions[indexPath.row].id,submitCount: facultyfeedbackQuestions[indexPath.row].submissionCount)
                    
                }
                
            }
            
            
                print("Rating: \(rating), IndexPath: \(indexPath.row)")
            }
        
        cell.layoutIfNeeded()
        cell.selectionStyle = .none
        return cell
    }
    
    @objc func submitbutton(_ sender: UIButton) {
        
        let buttonPosition:CGPoint = sender.convert(CGPoint.zero, to: tabelView)
        let indexPath = self.tabelView.indexPathForRow(at: buttonPosition)
        
        if facultyfeedbackQuestions[indexPath?.row ?? 0].rating == 0 || facultyfeedbackQuestions[indexPath?.row ?? 0].rating == nil {
            
            Utils.sharedInstance.showToast("Please give your rating!")
            
        }else{
            submitfeedBack(feedback_id: feedBackId, answer: facultyfeedbackQuestions[indexPath?.row ?? 0].rating, question_id: facultyfeedbackQuestions[indexPath?.row ?? 0].id, submitCount: facultyfeedbackQuestions[indexPath?.row ?? 0].submissionCount)
        }
    }
    
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
    
    }
    
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
        return UITableView.automaticDimension
    }
}

    
extension SubjectFeedbackVC {
    
    func getRatingInInteger(dataTeamId : RatingValue? ) -> Int {
        
        var dataMemberId = 0
        
        switch dataTeamId {
        case .double(let value):
            dataMemberId = Int(value)
            break
        case .string(_):
            break
        case .none: break
        }
        return dataMemberId
    }
    
    func getRatingInString(dataTeamId : RatingValue? ) -> String {
        
        var dataMemberId = ""
        
        switch dataTeamId {
        case .double(_):
            break
        case .string(let value):
            dataMemberId = value
            break
        case .none: break
            
        }
        return dataMemberId
    }
    
    
    func getfeedBack() {
        ProgressView.shared.showProgressView()
        let permas = ["feedback_id" : feedBackId ?? 0] as [String : Any]
        
        WebServices.shared.apiGet(serviceName: APIs.getfacultyFeedBackQuestions, parameters: permas) { [self] (response) in
            print("response\(response)")
            switch(response.result) {
            case .success(_):
                ProgressView.shared.hideProgressView()
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    // PORT EDIT: `as?` — `as! Int` crashed on a response without a numeric status.
                    if dic?["status"] as? Int == 200 {
                        
                        let data = try? JSONDecoder().decode(FacultyfeedbackQuestions.self, from:response.data!)
                        
//                        facultyfeedbackQuestions = data?.data ?? []
                        facultyfeedbackQuestions.removeAll()
                        
                        for i in 0..<(data?.data?.count ?? 0) {
                            
                            if getRatingInInteger(dataTeamId: data?.data?[i].value) == 0 || data?.data?[i].value == nil{
                                
                                facultyfeedbackQuestions.append(FacultyfeedbackQuestion(id: data?.data?[i].id, question: data?.data?[i].question, maxScale: data?.data?[i].maxScale, submissionCount: data?.data?[i].submissionCount, value: data?.data?[i].value, rating: data?.data?[i].rating))
                                
                            }else{
                                
                                facultyfeedbackQuestions.append(FacultyfeedbackQuestion(id: data?.data?[i].id, question: data?.data?[i].question, maxScale: data?.data?[i].maxScale, submissionCount: data?.data?[i].submissionCount, value: data?.data?[i].value, rating: Double(getRatingInInteger(dataTeamId: data?.data?[i].value))))
                                
                            }
                        }
                        
//                        for i in 0..<facultyfeedbackQuestions.count{
//                            
//                            if facultyfeedbackQuestions[i].submissionCount ?? 0 >= 2 {
//                                feedbackValidate = true
//                            }else{
//                                feedbackValidate = false
//                                break
//                            }
//                        }
                        
//                        if feedbackValidate == true {
//                            
//                            facultyfeedbackQuestions.removeAll()
//                            pageControl.isHidden = true
//                            ldesc.isHidden = true
//                            thanksView.isHidden = false
//                            self.Animate()
//                            
//                        }else{
                            
//                            thanksView.isHidden = true
//                            pageControl.currentPage = 0
//                            pageControl.numberOfPages = facultyfeedbackQuestions.count
                            
//                        }
                        
                        DispatchQueue.main.async {
                            self.tabelView.reloadData()
                        }
                        
                    }else{
                        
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
    
    func submitfeedBack(feedback_id : Int?,answer : Double?,question_id : Int?,submitCount : Int?)  {
        ProgressView.shared.showProgressView()
        let perams = [
            "feedback_id":feedback_id ?? 0,
            "answer": answer ?? 0,
            "question_id": question_id ?? 0
            ] as [String : Any]
        
        WebServices.shared.apiGet(serviceName:APIs.submitFacultyfeedBack, parameters:perams) { [self] (response) in
            switch(response.result) {
            case .success(_):
                print("Response :: \n \(response.result.value ?? "")")
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    // PORT EDIT: `as?` (was `as! Int`).
                    if dic!["status"] as? Int == 200 {
                        
                        isSubmit = true
                        Utils.sharedInstance.showToast("Successfully submitted feedback!")
                        DispatchQueue.main.async {
                            self.getfeedBack()
                        }
                        
                    }
                }else{
                    ProgressView.shared.hideProgressView()
                }
                ProgressView.shared.hideProgressView()
                break
            case .failure(_):
                ProgressView.shared.hideProgressView()
                let error = response.result.error as NSError?
                print("error"+(error?.localizedDescription ?? ""))
                break
            }
        }
    }
    
    func getUPActivityDetails(Id: Int?, presenter: UIViewController?)  {
        
        getActivityDetails = nil
        
        ProgressView.shared.showProgressView()
        
        let perams : [String : Any] = [
            "unit_feedback_id" : Id ?? 0
            ]
        print(perams)
        
        WebServices.shared.apiPost(serviceName:APIs.getUPTriggerUnitFeedback, parameters:perams)
        { [self] (response) in
            switch(response.result) {
            case .success(_):
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    
                    if dic!["status"] as? Int == 200{
                        let getModel = try? JSONDecoder().decode(UPActivityDetails.self, from: response.data!)
                        self.getActivityDetails = getModel?.data
                        
                        // PORT EDIT: CongratsBSVC moved from More.storyboard into Feedbacks.storyboard.
                        let storyBoard : UIStoryboard = UIStoryboard(name: "Feedbacks", bundle: nil)
                        let controller = storyBoard.instantiateViewController(withIdentifier: "CongratsBSVC") as! CongratsBSVC
                        controller.getActivityDetails = getActivityDetails

                        var isMultiplier = 0
                        var initiation_points = 0
                        if let points = getModel?.data?.initiation_points, points != 0 {
                            initiation_points = 85
                        }
                        if getActivityDetails?.finalPoints ?? 0 > 0 && getActivityDetails?.streakValue ?? 0 > 1.0 {
                            isMultiplier = 85
                        }

                        var isFluke = 0
                        if getActivityDetails?.flukeDeductionPercent ?? 0 > 0 {
                            isFluke = 44
                        }

                        var bottomBarHeight = self.view.safeAreaInsets.bottom
                        if (getActivityDetails?.rank ?? 0) > 0 && (getActivityDetails?.rank ?? 0) < 4 {
                            controller.isMedalViewToShow = true
                            isMultiplier = 85
                            bottomBarHeight += 605 + CGFloat(isFluke) + CGFloat(isMultiplier) + CGFloat(initiation_points)
                        } else {
                            controller.isMedalViewToShow = false
                            bottomBarHeight += 500 + CGFloat(isFluke) + CGFloat(isMultiplier) + CGFloat(initiation_points)
                        }

                        let sheet = SheetViewController(
                            controller: controller,
                            sizes: [.fixed(bottomBarHeight)],
                            options: SheetOptions(useInlineMode: false) // Don't use inline mode
                        )

                        sheet.cornerRadius = 30
                        sheet.allowPullingPastMaxHeight = false
                        // PORT EDIT: present from the captured navigation controller — see bback.
                        (presenter ?? self).present(sheet, animated: true, completion: nil)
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
}



