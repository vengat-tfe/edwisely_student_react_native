//
//  CourseRegGroupItemInsideTableVC.swift
//  Dummy_Project_ED
//
//  Created by TFE-002 on 28/04/25.
//

import UIKit
import NativeFeaturesCommon

class CourseRegGroupItemInsideTableVC: UITableViewCell {
    @IBOutlet weak var mainView_conTrailing: NSLayoutConstraint!
    @IBOutlet weak var mainView_conLeading: NSLayoutConstraint!
    @IBOutlet weak var lunderLine: UILabel!
    @IBOutlet weak var lfacultyName: UILabel!
    @IBOutlet weak var ltotalSlots: UILabel!
    @IBOutlet weak var mainView_height: NSLayoutConstraint!
    static var identifier: String {
        return "CourseRegGroupItemInsideTableVC"
    }
    
    static func nib() -> UINib {
        return UINib(nibName: "CourseRegGroupItemInsideTableVC", bundle: nil)
    }
        
    override func awakeFromNib() {
        super.awakeFromNib()
        self.lfacultyName.font = UIFont(name: "Poppins-Regular", size: 14)
        self.ltotalSlots.font = UIFont(name: "Poppins-Regular", size: 12)
    }

    override func setSelected(_ selected: Bool, animated: Bool) {
        super.setSelected(selected, animated: animated)

        // Configure the view for the selected state
    }
    
}
