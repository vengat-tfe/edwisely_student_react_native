//
//  SubjectFeedbackListVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 12/10/23.
//  Copyright © 2023 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit
import FittedSheets
import NativeFeaturesCommon

class SubjectFeedbackListVC: UIViewController {
    
    @IBOutlet weak var tabelView: UITableView!
    @IBOutlet weak var lsubject : UILabel!
    
    var unitId : String?
    var subjectName : String?
    var facultyfeedback : [FacultyfeedbackData] = []
    var viewFeedbackPage = true
    
    override func viewDidLoad() {
        super.viewDidLoad()
        
        self.navigationItem.setHidesBackButton(true, animated: false)
        self.navigationController?.interactivePopGestureRecognizer?.isEnabled = false
        self.navigationController?.navigationBar.isHidden = true
        
        tabelView.delegate = self
        tabelView.dataSource = self
        self.tabelView.register(FeedBackTableVC.nib(), forCellReuseIdentifier: FeedBackTableVC.identifier)
        lsubject.text = subjectName
        
    }
    
    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        
        self.getfeedBack(unitID: unitId ?? "0")
        
    }
    
    func fetchData<T: Codable>(obj : T.Type,inName: String) -> T? {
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
        
        self.navigationController?.popViewController(animated: true)
    }
}

extension SubjectFeedbackListVC: UITableViewDelegate, UITableViewDataSource {
    
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return facultyfeedback.count
    }
    
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell{
        
        let cell = tableView.dequeueReusableCell(withIdentifier: FeedBackTableVC.identifier, for: indexPath) as! FeedBackTableVC
        
        //        cell.lfacultyName.text = "by : \(facultyfeedback[indexPath.row].facultyName?.capitalized ?? "")"
        cell.lfeedbackName.text = facultyfeedback[indexPath.row].feedbackName?.capitalized
        cell.ltotalQuestion.text = "Q : \(facultyfeedback[indexPath.row].questions?.count ?? 0)"
        
        //        cell.ltime.text = "From : \(Utils.sharedInstance.getDateFromStringForddMMMyy(strDate:facultyfeedback[indexPath.row].startTime ?? ""))\nTo : \(Utils.sharedInstance.getDateFromStringForddMMMyy(strDate:facultyfeedback[indexPath.row].startTime ?? ""))"
        
        cell.lstartTime.text = (Utils.sharedInstance.getDateFromStringForWC(strDate: facultyfeedback[indexPath.row].startTime ?? ""))
        cell.lendTime.text = (Utils.sharedInstance.getDateFromStringForWC(strDate: facultyfeedback[indexPath.row].doe ?? ""))
        
        var mydates : [String] = []
        var dateFrom =  Date()
        var dateTo = Date()
        
        let startTime = facultyfeedback[indexPath.row].startTime ?? ""
        let startDate = Utils.sharedInstance.getDateFromStringWithyyyMMdd(strDate:facultyfeedback[indexPath.row].startTime ?? "")
        let endDate = Utils.sharedInstance.getDateFromStringWithyyyMMdd(strDate:facultyfeedback[indexPath.row].doe ?? "")
//        let startDate = "2024-05-06 23:58:59"
//        let endDate = "2024-05-10 23:58:59"
        
        if startTime != "" {
        if Utils.sharedInstance.today() < Utils.sharedInstance.getCreatedDate(postedDate: startTime) {
            cell.bfeedback.setTitle("Feedback yet to start", for: .normal)
            cell.bfeedback.isUserInteractionEnabled = false
        }else {
            cell.bfeedback.isUserInteractionEnabled = true
            
//            let fmt = DateFormatter()
//            fmt.dateFormat = "yyy-MM-dd"
//            dateFrom = fmt.date(from: startDate)! //
//            dateTo = fmt.date(from: endDate)! //
//            
//            while dateFrom <= dateTo {
//                mydates.append(fmt.string(from: dateFrom))
//                dateFrom = Calendar.current.date(byAdding: .day, value: 1, to: dateFrom)!
//            }
//            print(mydates)
//            
//            let currentDate = DateyyyMMdd()
//            print(currentDate)
            
//            for i in 0..<mydates.count {
//                
//                if mydates[i] == currentDate {
//                    
//                    for i in  0..<(facultyfeedback[indexPath.row].questions?.count ?? 0) {
//                        if facultyfeedback[indexPath.row].questions?[i].submissionCount ?? 0 >= 2 {
//                            cell.bfeedback.setTitle("   View feedback   ", for: .normal)
//                        }else{
//                            cell.bfeedback.setTitle("   Give feedback   ", for: .normal)
//                            break
//                        }
//                    }
//                    break
//                }else{
//                    if Utils.sharedInstance.today() < Utils.sharedInstance.getCreatedDate(postedDate: startTime)   {
//                        cell.bfeedback.setTitle("   Feedback yet to start   ", for: .normal)
//                    }else{
//                        cell.bfeedback.setTitle("   View feedback   ", for: .normal)
//                    }
//                }
//            }
            
            let fmt = DateFormatter()
            fmt.dateFormat = "yyyy-MM-dd"   // 👈 fix year format

            var mydates: [Date] = []
            // PORT EDIT: the legacy code force-unwrapped both parses and crashed the app
            // on an empty/unparseable `doe`. An unparseable range now yields no dates,
            // which falls through to the "yet to start" / "View feedback" branch below.
            if let from = fmt.date(from: startDate), let dateTo = fmt.date(from: endDate) {
            var dateFrom = from

            while dateFrom <= dateTo {
                mydates.append(dateFrom)   // 👈 store Date, not String
                dateFrom = Calendar.current.date(byAdding: .day, value: 1, to: dateFrom)!
            }
            }

            // Just for debugging
            print(mydates.map { fmt.string(from: $0) })

            let today = Date()

            if mydates.contains(where: { Calendar.current.isDate($0, inSameDayAs: today) }) {
                if let questions = facultyfeedback[indexPath.row].questions {
                    if questions.contains(where: { $0.submissionCount ?? 0 < 2 }) {
                        cell.bfeedback.setTitle("   Give feedback   ", for: .normal)
                    } else {
                        cell.bfeedback.setTitle("   View feedback   ", for: .normal)
                    }
                }
            } else {
                if Utils.sharedInstance.today() < Utils.sharedInstance.getCreatedDate(postedDate: startTime) {
                    cell.bfeedback.setTitle("   Feedback yet to start   ", for: .normal)
                } else {
                    cell.bfeedback.setTitle("   View feedback   ", for: .normal)
                }
            }

            
        }
        }else {
            cell.bfeedback.isUserInteractionEnabled = false
            cell.bfeedback.setTitle("Feedback yet to start", for: .normal)
        }
        
        cell.bfeedback.addTarget(self, action:#selector(self.feedbackbutton), for: .touchUpInside)
        
        cell.layoutIfNeeded()
        cell.selectionStyle = .none
        return cell
    }
    
    
    
    @objc func feedbackbutton(_ sender: UIButton) {
        
        let buttonPosition:CGPoint = sender.convert(CGPoint.zero, to: tabelView)
        let indexPath = self.tabelView.indexPathForRow(at: buttonPosition)
        
        var mydates : [String] = []
        var dateFrom =  Date()
        var dateTo = Date()
        
        let startDate = Utils.sharedInstance.getDateFromStringWithyyyMMdd(strDate:facultyfeedback[indexPath?.row ?? 0].startTime ?? "")
        let endDate = Utils.sharedInstance.getDateFromStringWithyyyMMdd(strDate:facultyfeedback[indexPath?.row ?? 0].doe ?? "")
        
        let fmt = DateFormatter()
        fmt.dateFormat = "yyyy-MM-dd"
        // PORT EDIT: was force-unwrapped (crash on an empty/unparseable date). An
        // unparseable range now opens the feedback read-only.
        if let from = fmt.date(from: startDate), let to = fmt.date(from: endDate) {
            dateFrom = from
            dateTo = to
        } else {
            dateFrom = Date(timeIntervalSince1970: 1)
            dateTo = Date(timeIntervalSince1970: 0)
        }
        
        while dateFrom <= dateTo {
            mydates.append(fmt.string(from: dateFrom))
            dateFrom = Calendar.current.date(byAdding: .day, value: 1, to: dateFrom)!
        }
        print(mydates)
        
        let currentDate = DateyyyMMdd()
        
//        for i in 0..<mydates.count {
//            if mydates[i] == currentDate {
//                viewFeedbackPage = false
//                break
//            }else{
//                viewFeedbackPage = true
//            }
//        }
        
        if mydates.contains(currentDate) {
            viewFeedbackPage = false
        } else {
            viewFeedbackPage = true
        }
        
        // PORT EDIT: the scene lives in Feedbacks.storyboard (was Main.storyboard).
        let storyBoard : UIStoryboard = UIStoryboard(name: "Feedbacks", bundle:nil)
        let nextViewController = storyBoard.instantiateViewController(withIdentifier: "SubjectFeedbackVC") as! SubjectFeedbackVC
        nextViewController.facultyName = facultyfeedback[indexPath?.row ?? 0].facultyName
        nextViewController.feedBackId = facultyfeedback[indexPath?.row ?? 0].feedbackID
        nextViewController.subjectName = subjectName
        nextViewController.viewFeedbackPage = viewFeedbackPage
        self.navigationController?.pushViewController(nextViewController, animated: true)
    }
    
    func DateyyyMMdd() -> String {
        let formatter = DateFormatter()
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: Date())
    }
    
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        
    }
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
        return UITableView.automaticDimension
    }
}

extension SubjectFeedbackListVC{
    
    func getfeedBack(unitID:String) {
        ProgressView.shared.showProgressView()
        let permas = ["unit_id" : unitId ?? ""] as [String : Any]
        
        ProgressView.shared.showProgressView()
        WebServices.shared.apiGet(serviceName: APIs.getfacultyFeedBack, parameters: permas) { [self] (response) in
            print("response\(response)")
            switch(response.result) {
            case .success(_):
                ProgressView.shared.hideProgressView()
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    // PORT EDIT: `as! Int` crashed on a response without a numeric status.
                    if dic?["status"] as? Int == 200 {
                        
                        let data = try? JSONDecoder().decode(Facultyfeedback.self, from:response.data!)
                        facultyfeedback = data?.data ?? []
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
}

// PORT EDIT: the legacy file also declared `class Dates` here — unused anywhere, removed.
