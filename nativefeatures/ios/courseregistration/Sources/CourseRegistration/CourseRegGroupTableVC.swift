//
//  CourseRegGroupTableVC.swift
//  Dummy_Project_ED
//
//  Created by TFE-002 on 28/04/25.
//

import UIKit
import NativeFeaturesCommon

class CourseRegGroupTableVC: UITableViewCell {
    @IBOutlet weak var mainView:UIView!
    @IBOutlet weak var lviewAllsubjects: UILabel!
    @IBOutlet weak var ldesc: UILabel!
    @IBOutlet weak var ltitle: UILabel!
    
    static var identifier: String {
        return "CourseRegGroupTableVC"
    }
    
    static func nib() -> UINib {
        return UINib(nibName: "CourseRegGroupTableVC", bundle: nil)
    }
    override func awakeFromNib() {
        super.awakeFromNib()
        self.ldesc.font = UIFont(name: "Poppins-Regular", size: 14)
        self.ltitle.font = UIFont(name: "Poppins-Regular", size: 14)
        self.lviewAllsubjects.font = UIFont(name: "Poppins-Regular", size: 14)
    }

    override func setSelected(_ selected: Bool, animated: Bool) {
        super.setSelected(selected, animated: animated)
        self.mainView.layer.cornerRadius = 24
        self.mainView.layer.borderWidth = 1
        self.mainView.layer.borderColor = UIColor(hex: "F4F6F8").cgColor
        self.mainView.layer.shadowOpacity = 1
        self.mainView.layer.shadowColor = UIColor(hex: "F4F6F8").cgColor
        self.mainView.layer.shadowOffset = CGSize(width: 2, height: 2)
        self.mainView.layer.shadowRadius = 0
        self.mainView.layer.shouldRasterize = true
        self.mainView.layer.rasterizationScale = UIScreen.main.scale
    }
    
}
