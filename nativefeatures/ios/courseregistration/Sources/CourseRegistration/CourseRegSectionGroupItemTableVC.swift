//
//  CourseRegGroupItemTableVC.swift
//  Dummy_Project_ED
//
//  Created by TFE-002 on 28/04/25.
//

import UIKit
import NativeFeaturesCommon

protocol CourseRegSectionGroupItemTableVCDelegate: AnyObject {
    func didReloadOfView(index: Int,subjectsList: [SubjectsList])
}

class CourseRegSectionGroupItemTableVC: UITableViewCell {
    @IBOutlet weak var ltitle: UILabel!
    var subjectsList = [SubjectsList]()
    var GroupName : String?
    var isEnrollType = 1
    @IBOutlet weak var vtitle_height: NSLayoutConstraint!
    var tableViewOfMain : UITableView?
    
    var bucket_rule_min : Int?
    var bucket_rule_max : Int?
    
//    @IBOutlet weak var lseletedSlots: UILabel!
//    @IBOutlet weak var tchooseFaculty: UITextField!
//    @IBOutlet weak var bchooseFaculty: UIButton!
//    @IBOutlet weak var idrpDwn: UIButton!
//    @IBOutlet weak var lslotsClosed: UILabel!
//    @IBOutlet weak var vchooseFacultyOuter: UIView!
//    @IBOutlet weak var vchooseFaculty: UIView!
    @IBOutlet weak var tableView_height: NSLayoutConstraint!
    @IBOutlet weak var vtitle: UIView!
    @IBOutlet weak var tableView: UITableView!
//    @IBOutlet weak var lsubTitle: UILabel!
    var index = 0
//
//    @IBOutlet weak var idrpDwn_Width: NSLayoutConstraint!
    weak var delegate: CourseRegSectionGroupItemTableVCDelegate?
    static var identifier: String {
        return "CourseRegSectionGroupItemTableVC"
    }
    
    static func nib() -> UINib {
        return UINib(nibName: "CourseRegSectionGroupItemTableVC", bundle: nil)
    }
    var indexPathFromOuter: IndexPath?
    var onCellTap: ((IndexPath, String, Int, String, String, String, String, Int) -> Void)?
//    var faulty = [ChooseFaulty]()
    
    override func awakeFromNib() {
        super.awakeFromNib()
        
        
        
        self.ltitle.font = UIFont(name: "Poppins-Regular", size: 16)
//        self.lsubTitle.font = UIFont(name: "Poppins-Medium", size: 16)
//        self.lseletedSlots.font = UIFont(name: "Poppins-Regular", size: 12)
//        self.lslotsClosed.font = UIFont(name: "Poppins-Regular", size: 12)
//        
//        self.tchooseFaculty.font = UIFont(name: "Poppins-Regular", size: 14)
        
        self.tableView.delegate = self
        self.tableView.dataSource = self
        self.tableView.register(CourseRegGroupItemTableVC.nib(), forCellReuseIdentifier: CourseRegGroupItemTableVC.identifier)
        
        self.tableView_height.constant = CGFloat.greatestFiniteMagnitude
        self.tableView.reloadData()
        self.tableView.layoutIfNeeded()
        self.tableView_height.constant = self.tableView.contentSize.height
    }

    override func setSelected(_ selected: Bool, animated: Bool) {
        super.setSelected(selected, animated: animated)

        
    }
    
    func applyCornerRadius(){
        
        self.tableView.layer.cornerRadius = 24
        self.tableView.layer.borderWidth = 1
        self.tableView.layer.borderColor = UIColor(hex: "F4F6F8").cgColor
        self.tableView.layer.shadowOpacity = 1
        self.tableView.layer.shadowColor = UIColor(hex: "F4F6F8").cgColor
        self.tableView.layer.shadowOffset = CGSize(width: 2, height: 2)
        self.tableView.layer.shadowRadius = 0
        self.tableView.layer.shouldRasterize = true
        self.tableView.layer.rasterizationScale = UIScreen.main.scale
    }
    
  
    
}
extension CourseRegSectionGroupItemTableVC:UITableViewDataSource,UITableViewDelegate {
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return  subjectsList.count
    }
    
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        
        if self.isEnrollType == 1 {
            let cell = self.tableView.dequeueReusableCell(withIdentifier: "CourseRegGroupItemTableVC", for: indexPath) as! CourseRegGroupItemTableVC
            cell.tag = 0
            cell.ltitle.text = self.getHintContent(min: subjectsList[indexPath.row].bucket_rule_min ?? 0 , max: subjectsList[indexPath.row].bucket_rule_max ?? 0, linkedCourse: subjectsList[indexPath.row].bucket_is_elective ?? 0 )
            cell.faulty =  subjectsList[indexPath.row].faulty
            cell.lsubTitle.text = subjectsList[indexPath.row].subjects
            if indexPath.row == 0 {
                if subjectsList[indexPath.row].bucket_is_elective == -1 {
                    cell.view_linkedcourses.isHidden = false
                }else {
                    cell.view_linkedcourses.isHidden = true
                }
                cell.vtitle.isHidden = false
                cell.lline.isHidden = true
            }else {
                cell.view_linkedcourses.isHidden = true
                cell.vtitle.isHidden = true
                cell.lline.isHidden = false
            }
            cell.bcheck.isHidden = true
            
            cell.tableView_height.constant = CGFloat.greatestFiniteMagnitude
            cell.tableView.reloadData()
            cell.tableView.layoutIfNeeded()
            cell.tableView_height.constant = cell.tableView.contentSize.height
            cell.lslotsClosed.isHidden = true
            
            
            //    cell.tableView_height.constant = CGFloat.greatestFiniteMagnitude
            //    cell.tableView.reloadData(completion: {
            //        cell.tableView.layoutIfNeeded()
            //        cell.tableView_height.constant = cell.tableView.contentSize.height
            //    })
            
            
            return cell
        }else {
            
            let cell = self.tableView.dequeueReusableCell(withIdentifier: "CourseRegGroupItemTableVC", for: indexPath) as! CourseRegGroupItemTableVC
            cell.tag = 1
            cell.indexPathFromOuter = indexPath
            cell.ltitle.text = self.getHintContent(min: subjectsList[indexPath.row].bucket_rule_min ?? 0 , max: subjectsList[indexPath.row].bucket_rule_max ?? 0, linkedCourse: subjectsList[indexPath.row].bucket_is_elective ?? 0)
           // cell.ltitle.text = GroupName
            cell.lline.isHidden = true
            cell.lsubTitle.text = subjectsList[indexPath.row].subjects ?? ""
            cell.faulty =  subjectsList[indexPath.row].faulty
            cell.vchooseFaculty.layer.cornerRadius = 10
            cell.vchooseFaculty.layer.borderWidth = 1
            
            cell.vchooseFaculty.layer.cornerRadius = 10
            cell.vchooseFaculty.layer.borderWidth = 1
            if indexPath.row == 0 {
                if subjectsList[indexPath.row].bucket_is_elective == -1 {
                    cell.view_linkedcourses.isHidden = false
                }else {
                    cell.view_linkedcourses.isHidden = true
                }
                cell.vtitle.isHidden = false
            }else {
                cell.view_linkedcourses.isHidden = true
                cell.vtitle.isHidden = true
            }
            
            if subjectsList[indexPath.row].bucket_is_elective == -1 {
                cell.bcheck.isHidden = true
            }else {
                cell.bcheck.isHidden = false
            }
            
            if self.subjectsList[indexPath.row].selectedFaculty != "" && self.subjectsList[indexPath.row].selectedFaculty != nil{
                cell.tchooseFaculty.text = "\(self.subjectsList[indexPath.row].selectedFaculty ?? "" )"
                cell.lseletedSlots.text = "\(self.subjectsList[indexPath.row].selectedSlots ?? 0 ) slots"
            }else {
                cell.lseletedSlots.text = ""
                cell.tchooseFaculty.text = ""
            }
            
            if subjectsList[indexPath.row].isexpend == true {
                cell.tableView.isHidden = false
                cell.tableView_height.constant = CGFloat.greatestFiniteMagnitude
                cell.tableView.reloadData()
                cell.tableView.layoutIfNeeded()
                cell.tableView_height.constant = cell.tableView.contentSize.height + 10
                if self.subjectsList[indexPath.row].selectedSlots == 0 && self.subjectsList[indexPath.row].selectedFaculty != "" && self.subjectsList[indexPath.row].selectedFaculty != nil{
                    cell.vchooseFaculty.layer.borderColor = UIColor(hex: "F44336").cgColor
                    cell.vchooseFaculty.backgroundColor =  UIColor(hex: "FEECEB")
                    cell.lslotsClosed.isHidden = false
                    cell.lseletedSlots.textColor =  UIColor(hex: "F44336")
                    cell.idrpDwn.tintColor = UIColor(hex: "F44336")
                }else {
                    cell.vchooseFaculty.layer.borderColor = UIColor(hex: "DFE3E8").cgColor
                    cell.lslotsClosed.isHidden = true
                    cell.lseletedSlots.textColor =  UIColor(hex: "1076D4")
                    cell.idrpDwn.tintColor = UIColor(hex: "919EAB")
                    cell.vchooseFaculty.backgroundColor =  .white
                    
                }
                
            }else {
                cell.tableView.isHidden = true
                
                if self.subjectsList[indexPath.row].selectedSlots == 0 && self.subjectsList[indexPath.row].selectedFaculty != "" && self.subjectsList[indexPath.row].selectedFaculty != nil{
                    cell.vchooseFaculty.layer.borderColor = UIColor(hex: "F44336").cgColor
                    cell.vchooseFaculty.backgroundColor =  UIColor(hex: "FEECEB")
                    cell.lseletedSlots.textColor =  UIColor(hex: "F44336")
                    cell.idrpDwn.tintColor = UIColor(hex: "F44336")
                    cell.lslotsClosed.isHidden = false
                }else {
                    cell.vchooseFaculty.layer.borderColor = UIColor(hex: "DFE3E8").cgColor
                    cell.lslotsClosed.isHidden = true
                    cell.lseletedSlots.textColor =  UIColor(hex: "1076D4")
                    cell.idrpDwn.tintColor = UIColor(hex: "919EAB")
                    cell.vchooseFaculty.backgroundColor =  .white
                    
                }
            }
            
//            if subjectsList[indexPath.row].isEntrolled == true {
//                cell.lseletedSlots.text = "Enrolled"
//                cell.lseletedSlots.textColor =  UIColor(hex: "4ECD56")
//                cell.idrpDwn_Width.constant = 0
//            }else{
//                cell.idrpDwn_Width.constant = 25
//            }
            cell.idrpDwn_Width.constant = 25
            cell.onCellTap = { [weak self] selctedIndexPath, facultyName, facultySlots, redis_key, facultyID, sectionID, sectionName, innerIndex in
                
                self?.subjectsList[selctedIndexPath.row].selectedFaculty = facultyName
                self?.subjectsList[selctedIndexPath.row].selectedSlots = facultySlots
                self?.subjectsList[selctedIndexPath.row].selectedRedis_key = redis_key
                
                self?.subjectsList[selctedIndexPath.row].selectedFacultyID = facultyID
                self?.subjectsList[selctedIndexPath.row].selectedSectionId = sectionID
                self?.subjectsList[selctedIndexPath.row].selectedSectionName = sectionName
                
                if facultySlots > 0 {
                    self?.subjectsList[selctedIndexPath.row].isexpend = self?.subjectsList[selctedIndexPath.row].isexpend == true ? false:true
                }
                
                if self?.subjectsList[selctedIndexPath.row].isGroupedLinked == true {
                    for i in 0..<(self?.subjectsList.count ?? 0) {
                        let subjectData = self!.subjectsList[i]
                        if subjectData.isGroupedLinked == true{
                            let facultyData = subjectData.faulty[innerIndex]
                            self?.subjectsList[i].selectedFaculty = facultyData.facultyName
                            self?.subjectsList[i].selectedSlots = facultyData.slots
                            self?.subjectsList[i].selectedRedis_key = facultyData.redis_key
                            
                            self?.subjectsList[i].selectedFacultyID = facultyData.facultyID
                            self?.subjectsList[i].selectedSectionId = facultyData.sectionId
                            self?.subjectsList[i].selectedSectionName = facultyData.sectionName
                        }
                        
                    }
                }
                
                self?.tableView_height.constant = CGFloat.greatestFiniteMagnitude
                self?.tableView.reloadData()
                self?.tableView.layoutIfNeeded()
                self?.tableView_height.constant = self?.tableView.contentSize.height ?? 0
                
                self?.delegate?.didReloadOfView(index: self?.index ?? 0, subjectsList: self?.subjectsList ?? [])
                
            }
            
            cell.vchooseFacultyOuter.isHidden = false
            
//            if subjectsList[indexPath.row].isEntrolled == true {
//                cell.vchooseFaculty.alpha = 0.7
//                cell.bchooseFaculty.isUserInteractionEnabled = false
//            }else{
//                cell.vchooseFaculty.alpha = 1.0
//                cell.bchooseFaculty.isUserInteractionEnabled = true
//                cell.bchooseFaculty.addTarget(self, action: #selector(bchooseFaculty), for: .touchUpInside)
//                
//            }
            
            cell.bcheck.addTarget(self, action: #selector(bchooseSubject), for: .touchUpInside)
            
            if subjectsList[indexPath.row].isSelected == true {
                
                cell.bcheck.setImage(UIImage(named: "pm_ic_checkBox"), for: .normal)
                cell.vchooseFaculty.alpha = 1.0
                cell.bchooseFaculty.isUserInteractionEnabled = true
                cell.bchooseFaculty.addTarget(self, action: #selector(bchooseFaculty), for: .touchUpInside)
                
            }else{
                
                cell.bcheck.setImage(UIImage(named: "pm_ic_unCheckBox"), for: .normal)
                cell.vchooseFaculty.alpha = 0.7
                cell.bchooseFaculty.isUserInteractionEnabled = false
            }
            
            return cell
        }
    }
    
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
        return UITableView.automaticDimension
    }
    
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        
    }
    
    func getHintContent(min: Int, max: Int, linkedCourse: Int) -> String {
        
        if min == 0 {
            var maxStr = ""
            if max > 1 {
                maxStr = " Max. \(max) courses can select."
            }
            return "Please select any one course.\(maxStr)"
        } else {
            var minStr = min == 1
                ? "Please select min. 1 course."
                : "Please select min. \(min) courses."

            var maxStr = ""
            if max > 1 {
                maxStr = " Max. \(max) courses can select."
            }

            if min == max {
                minStr = min == 1
                    ? "Please select any one course."
                    : "Please select any \(min) courses."
                
                if linkedCourse == -1 {
                    minStr = "Selecting any course faculty will auto select the other course faculty"
                }
                maxStr = ""
            }

            return "\(minStr)\(maxStr)"
        }
    }

    
    @objc func bchooseFaculty(_ sender:UIButton){
        
        
       // self.isFirstTime = false
        let buttonPosition = sender.convert(CGPoint.zero, to: self.tableView)
        if let indexPath = self.tableView.indexPathForRow(at: buttonPosition) {
            self.subjectsList[indexPath.row].isexpend = self.subjectsList[indexPath.row].isexpend == true ? false:true
            
//            self.tableView_height.constant = CGFloat.greatestFiniteMagnitude
//            self.tableView.reloadData()
//            self.tableView.layoutIfNeeded()
//            self.tableView_height.constant = self.tableView.contentSize.height
            
            if indexPath.row == self.subjectsList.count - 1 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [self] in
//                    let bottomOffset = CGPoint(x: 0, y: self.tableView.contentSize.height - self.tableView.bounds.size.height + self.tableView.contentInset.bottom)
//                    if bottomOffset.y > 0 {
//                        self.tableView.setContentOffset(bottomOffset, animated: true)
//                    }
                    
                }
               
              //  self.tableViewOfMain?.reloadData()
            }
            self.delegate?.didReloadOfView(index: self.index, subjectsList: self.subjectsList)
        }
    }
    
    @objc func bchooseSubject(_ sender:UIButton){
        
        let buttonPosition = sender.convert(CGPoint.zero, to: self.tableView)
        if let indexPath = self.tableView.indexPathForRow(at: buttonPosition) {
            
            if subjectsList[indexPath.row].isSelected == true {
                
                subjectsList[indexPath.row].selectedFaculty = ""
                subjectsList[indexPath.row].selectedSlots = 0
                subjectsList[indexPath.row].selectedRedis_key = ""
                
                subjectsList[indexPath.row].selectedFacultyID = ""
                subjectsList[indexPath.row].selectedSectionId = ""
                subjectsList[indexPath.row].selectedSectionName = ""
                
                subjectsList[indexPath.row].isSelected?.toggle()
            }else{
                let selectedCount = subjectsList.filter { $0.isSelected ?? false }.count
                
                if selectedCount < subjectsList[indexPath.row].bucket_rule_max ?? 0 {
                    subjectsList[indexPath.row].isSelected?.toggle()
                }else {
                    if subjectsList[indexPath.row].bucket_rule_max ?? 0 > 1 {
                        Utils.sharedInstance.showToast("You can select only \(subjectsList[indexPath.row].bucket_rule_max ?? 0) max. courses")
                    }else {
                        Utils.sharedInstance.showToast("You can select only one course")
                    }
                }
            }
            
            
//            tableView.reloadRows(at: [indexPath], with: .none)
            self.delegate?.didReloadOfView(index: self.index, subjectsList: self.subjectsList)
            
        }
    }
}
