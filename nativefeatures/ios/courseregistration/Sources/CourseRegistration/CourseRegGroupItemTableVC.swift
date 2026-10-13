//
//  CourseRegGroupItemTableVC.swift
//  Dummy_Project_ED
//
//  Created by TFE-002 on 28/04/25.
//

import UIKit
import NativeFeaturesCommon

class CourseRegGroupItemTableVC: UITableViewCell {
    @IBOutlet weak var view_sub_linkedCourses: UIView!
    @IBOutlet weak var view_linkedcourses: UIView!
    @IBOutlet weak var ltitle: UILabel!
    
    @IBOutlet weak var lseletedSlots: UILabel!
    @IBOutlet weak var tchooseFaculty: UITextField!
    @IBOutlet weak var bchooseFaculty: UIButton!
    @IBOutlet weak var idrpDwn: UIButton!
    @IBOutlet weak var lslotsClosed: UILabel!
    @IBOutlet weak var vchooseFacultyOuter: UIView!
    @IBOutlet weak var vchooseFaculty: UIView!
    @IBOutlet weak var tableView_height: NSLayoutConstraint!
    @IBOutlet weak var vtitle: UIView!
    @IBOutlet weak var tableView: UITableView!
    @IBOutlet weak var lsubTitle: UILabel!
    
    @IBOutlet weak var bcheck: UIButton!
    @IBOutlet weak var lline: UILabel!
    @IBOutlet weak var idrpDwn_Width: NSLayoutConstraint!
    
    static var identifier: String {
        return "CourseRegGroupItemTableVC"
    }
    
    static func nib() -> UINib {
        return UINib(nibName: "CourseRegGroupItemTableVC", bundle: nil)
    }
    var indexPathFromOuter: IndexPath?
    var onCellTap: ((IndexPath, String, Int, String, String, String, String, Int) -> Void)?
    var faulty = [ChooseFaulty]()
    
    override func awakeFromNib() {
        super.awakeFromNib()
        
        self.ltitle.font = UIFont(name: "Poppins-Regular", size: 14)
        self.lsubTitle.font = UIFont(name: "Poppins-Medium", size: 16)
        self.lseletedSlots.font = UIFont(name: "Poppins-Regular", size: 12)
        self.lslotsClosed.font = UIFont(name: "Poppins-Regular", size: 12)
        
        self.tchooseFaculty.font = UIFont(name: "Poppins-Regular", size: 14)
        self.view_sub_linkedCourses.layer.cornerRadius = 12
        
        self.tableView.delegate = self
        self.tableView.dataSource = self
        self.tableView.register(CourseRegGroupItemInsideTableVC.nib(), forCellReuseIdentifier: CourseRegGroupItemInsideTableVC.identifier)
        
//        self.tableView_height.constant = CGFloat.greatestFiniteMagnitude
//        self.tableView.reloadData()
//        self.tableView.layoutIfNeeded()
//        self.tableView_height.constant = self.tableView.contentSize.height
    }

    override func setSelected(_ selected: Bool, animated: Bool) {
        super.setSelected(selected, animated: animated)


    }

    override func prepareForReuse() {
        super.prepareForReuse()
        // Reset the nested table's cached row count on reuse. Otherwise a
        // reused cell keeps the previous subject's row count and can ask for
        // rows beyond the next subject's `faulty` array -> "Index out of range".
        faulty = []
        tableView?.reloadData()
    }
    
    
  
    
}
extension CourseRegGroupItemTableVC:UITableViewDataSource,UITableViewDelegate {
    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
        return  faulty.count
    }
    
    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = self.tableView.dequeueReusableCell(withIdentifier: "CourseRegGroupItemInsideTableVC", for: indexPath) as! CourseRegGroupItemInsideTableVC
        // Guard against a stale reused inner table requesting a row that no
        // longer exists in the current `faulty` array.
        guard indexPath.row < faulty.count else { return cell }
        let item = faulty[indexPath.row]
        cell.lfacultyName.text = item.facultyName ?? ""
        cell.ltotalSlots.text = "\(item.slots ?? 0) slots"
        if self.tag == 1 {
            cell.mainView_height.constant = 45
            if indexPath.row == self.faulty.count - 1 {
                cell.lunderLine.isHidden = true
            }else {
                cell.lunderLine.isHidden = false
            }
            cell.mainView_conLeading.constant = 10
            cell.mainView_conTrailing.constant = 10
            
            if item.slots == 0{
                cell.ltotalSlots.textColor =  UIColor(hex: "F44336")
                cell.lfacultyName.textColor =  UIColor(hex: "919EAB")
            }else {
                cell.ltotalSlots.textColor =  UIColor(hex: "1076D4")
                cell.lfacultyName.textColor =  UIColor(hex: "212B36")
            }
            
        }else {
            cell.mainView_height.constant = 25
            cell.lunderLine.isHidden = true
            cell.mainView_conLeading.constant = 0
            cell.mainView_conTrailing.constant = 10
            //        cell.ltotalSlots.textColor =  UIColor(hex: "1076D4")
            //        cell.lfacultyName.textColor =  UIColor(hex: "212B36")
            if item.slots == 0{
                cell.ltotalSlots.textColor =  UIColor(hex: "F44336")
                cell.lfacultyName.textColor =  UIColor(hex: "919EAB")
            }else {
                cell.ltotalSlots.textColor =  UIColor(hex: "1076D4")
                cell.lfacultyName.textColor =  UIColor(hex: "212B36")
            }
        }
        
        
        return cell
    }
    
    func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
        return UITableView.automaticDimension
    }
    
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        guard let indexPathFromOuter = indexPathFromOuter else { return }
        guard indexPath.row < faulty.count else { return }
        let faultyItem = faulty[indexPath.row]
        self.onCellTap?(indexPathFromOuter, faultyItem.facultyName ?? "", faultyItem.slots ?? 0,faultyItem.redis_key ?? "",faultyItem.facultyID ?? "", faultyItem.sectionId ?? "", faultyItem.sectionName ?? "", indexPath.row)
    }
}
