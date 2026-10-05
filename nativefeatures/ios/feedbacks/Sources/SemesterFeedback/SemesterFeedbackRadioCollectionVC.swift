//
//  SemesterFeedbackRadioCollectionVC.swift
//  FeedbacksNative — ported from the legacy iOS student app. Changes are marked PORT EDIT.
//
//  Created by Vignesh Kumar on 08/04/24.
//  Copyright © 2024 HAKATE Technologies Pvt Ltd. All rights reserved.
//

import UIKit

class SemesterFeedbackRadioCollectionVC: UICollectionViewCell {
    
    @IBOutlet weak var bradio: UIButton!
    @IBOutlet weak var ltitle: UILabel!
    
    var buttonAction: (() -> Void)?
    
    var tableViewIndexPath: IndexPath?
    weak var tableView: UITableView?
    
    static let identifier = "SemesterFeedbackRadioCollectionVC"
    static func nib() -> UINib {
        return UINib(nibName: "SemesterFeedbackRadioCollectionVC",
                     bundle: nil)
    }
    
    override func awakeFromNib() {
        super.awakeFromNib()
        bradio.addTarget(self, action: #selector(buttonTapped), for: .touchUpInside)
    }
    
    @objc func buttonTapped() {
        buttonAction?()
    }
}



