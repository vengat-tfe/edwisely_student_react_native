//
//  semesterFeedbackListVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 08/02/24.
//  Copyright © 2024 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit
import NativeFeaturesCommon

class semesterFeedbackListVC: UIViewController {
    
    @IBOutlet weak var tabelView: UITableView!
    @IBOutlet weak var ltitle: UILabel!
    
    var feedback = [Feedback]()
    var titleText : String?
    var submittedIndex = 0
    
    override func viewDidLoad() {
        super.viewDidLoad()
        
        ltitle.text = titleText
        // (Reset when the flow is dismissed — FBHostNavigationController. The legacy app
        // never reset it, so the device stayed awake app-wide after a semester feedback.)
        UIApplication.shared.isIdleTimerDisabled = true
        
        self.navigationItem.setHidesBackButton(true, animated: false)
        self.navigationController?.interactivePopGestureRecognizer?.isEnabled = false
        self.navigationController?.navigationBar.isHidden = true
        
        tabelView.delegate = self
        tabelView.dataSource = self
        self.tabelView.register(semesterFeedbackListTableVC.nib(), forCellReuseIdentifier: semesterFeedbackListTableVC.identifier)
        
    }
    
    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        
        feedback.removeAll()
        // PORT EDIT: `?? []` — was force-unwrapped. The key is written by the bridge from
        // the list React Native passes to `open` (the legacy host screen wrote it).
        let models = self.fetchData(obj: [Feedback].self, inName: kSemesterFeedbacksKey) ?? []
        feedback = models
        if let fooOffset = feedback.firstIndex(where: {$0.submitted == 0}) {
            submittedIndex = fooOffset
        }else {
            submittedIndex = feedback.count - 1
        }
        tabelView.reloadData()
        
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
        // PORT EDIT: leaving is always allowed. This used to block the student behind a
        // "Please submit all the feedback" alert until every subject was done — and back is the
        // only exit from the flow, so the alert trapped them on the screen. Same change as the
        // Android side (SemesterFeedbackListActivity.onBackPressed).
        self.navigationController?.popViewController(animated: true)
    }
}

extension semesterFeedbackListVC: UITableViewDelegate, UITableViewDataSource {
    
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return feedback.count
    }
    
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell{
        
        let cell = tableView.dequeueReusableCell(withIdentifier: semesterFeedbackListTableVC.identifier, for: indexPath) as! semesterFeedbackListTableVC
        
        cell.lsubjectName.text = feedback[indexPath.row].title
        
        if feedback[indexPath.row].submitted == 0 {
            cell.lsubjectName.font = UIFont(name: fontMedium, size: 15)
            cell.lstates.font = UIFont(name: fontMedium, size: 15)
            cell.lstates.textColor = .systemRed
            
            cell.mainView.backgroundColor = .white
            
            if self.submittedIndex == indexPath.row {
                cell.bstart.isHidden = false
                cell.bstart_height.constant = 35
                cell.lstates.text = ""
//                cell.bstart.isUserInteractionEnabled = true
//                cell.bstart.alpha = 1.0
            }else{
                cell.bstart.isHidden = true
                cell.bstart_height.constant = 0
                cell.lstates.text = "► Not Submitted"
//                cell.bstart.isUserInteractionEnabled = false
//                cell.bstart.alpha = 0.5
            }
        }else{
            cell.lsubjectName.font = UIFont(name: fontBold, size: 16)
            cell.lstates.font = UIFont(name: fontBold, size: 16)
            cell.lstates.text = "► Submitted"
            cell.lstates.textColor = .systemGreen
            cell.bstart.isHidden = true
            cell.bstart_height.constant = 0
//            cell.mainView.backgroundColor = .tertiarySystemGroupedBackground
        }
        
        cell.bstart.addTarget(self, action:#selector(self.startButton), for: .touchUpInside)
        
        cell.layoutIfNeeded()
        cell.selectionStyle = .none
        return cell
    }
    
    @objc func startButton(_ sender: UIButton) {
        
        let buttonPosition:CGPoint = sender.convert(CGPoint.zero, to:self.tabelView)
        let indexPath = self.tabelView.indexPathForRow(at: buttonPosition)
        
        // PORT EDIT: the scene lives in Feedbacks.storyboard (was Main.storyboard).
        let storyBoard : UIStoryboard = UIStoryboard(name: "Feedbacks", bundle:nil)
        let nextViewController = storyBoard.instantiateViewController(withIdentifier: "semesterFeedbackQuestionVC") as! semesterFeedbackQuestionVC
//        nextViewController.feedbackQuestions = feedback[indexPath?.row ?? 0].feedbackQuestions ?? []
        nextViewController.feedbackId = feedback[indexPath?.row ?? 0].id
        nextViewController.Index = indexPath?.row
        nextViewController.titleText = titleText
//        nextViewController.ratingScale = feedback[indexPath?.row ?? 0].ratingScale
        self.navigationController?.pushViewController(nextViewController, animated: true)
        
    }
    
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        
    }
    
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
        return UITableView.automaticDimension
    }
}
