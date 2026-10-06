//
//  CourseRegGroupItemVC.swift
//  Dummy_Project_ED
//
//  Created by TFE-002 on 28/04/25.
//

import UIKit
import FirebaseFirestore
import NativeFeaturesCommon

class CourseRegGroupItemVC: UIViewController {
    
    @IBOutlet weak var benroll: UIView!
    @IBOutlet weak var tableView: UITableView!
    @IBOutlet weak var lenrollEndsCount: UILabel!
    @IBOutlet weak var ltitle: UILabel!
    
    @IBOutlet weak var tableView_height: NSLayoutConstraint!
    @IBOutlet weak var venrollment: UIView!
    @IBOutlet weak var lstaticEnrollment: UILabel!
    @IBOutlet weak var lsem: UILabel!
    
    var courseRegistrationData: CourseRegistrationData?
    var subjectsList = [SubjectsList]()
    var subjectListModel : [CRSubject] = []
    
    var subjectsListbucket = [GroupOfSubjectWithSections]()
    
    let db = Firestore.firestore()
    
    var targetGroupID : String?
    var GroupName : String?
    
    var countdownTimer: Timer?
    var endTime : String?
    
    var csmIds : String?
    var divisionID : String?
    
    var academicID : String?
    
    var subjectListener: ListenerRegistration?
    var sectionListeners: [ListenerRegistration] = []
    
    var timer: Timer?
    
    // PORT EDIT (leak/crash-safety): see CourseRegGroupVC.deinit. `stopTimer()` runs in
    // viewWillDisappear, but that does not fire for every teardown path, and the
    // countdown timer was never invalidated at all.
    deinit {
        subjectListener?.remove()
        subjectListener = nil
        sectionListeners.forEach { $0.remove() }
        sectionListeners.removeAll()
        timer?.invalidate()
        timer = nil
        countdownTimer?.invalidate()
        countdownTimer = nil
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        
        ProgressView.shared.showProgressView()
        
        self.benroll.layer.cornerRadius = 12
        self.ltitle.font = UIFont(name: "Poppins-Regular", size: 20)
        self.lsem.font = UIFont(name: "Poppins-SemiBold", size: 14)
        self.lenrollEndsCount.font = UIFont(name: "Poppins-Medium", size: 16)
        self.lstaticEnrollment.font = UIFont(name: "Poppins-Regular", size: 14)
        self.venrollment.layer.cornerRadius = 12
       
        
        self.tableView.delegate = self
        self.tableView.dataSource = self
        self.tableView.register(CourseRegSectionGroupItemTableVC.nib(), forCellReuseIdentifier: CourseRegSectionGroupItemTableVC.identifier)
        
        self.tableView.register(CourseRegGroupItemTableVC.nib(), forCellReuseIdentifier: CourseRegGroupItemTableVC.identifier)
        
        lsem.text = "Sem \(UserManager.shared.session?.semesterId ?? 0)"
        
    }
    
    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        Utils.sharedInstance.setStatusBarBackgroundColor(color: UIColor.init(hexString: "#5D65FF"))
        startCountdownTimer(timerLabel: lenrollEndsCount, endTimeString: endTime ?? "")
        
        academicID = "\(UserManager.shared.session?.collegeId ?? 0)_\(UserDefaults.standard.academicYearID ?? 0)_\(UserManager.shared.session?.semesterId ?? 0)"
        
//        academicID = "64_5_2"
        
        fetchSubjectsFilteredByGroup()
    }
    
    override func viewWillDisappear(_ animated: Bool) {
            super.viewWillDisappear(animated)
            stopTimer()
        }
    
//    func fetchSubjectsFilteredByGroup() {
//        
//        subjectsList.removeAll()
//        
//        let baseRef = db.collection("course_registration_subjects").document(academicID ?? "")
//        
//        baseRef.collection("subjects").getDocuments { [weak self] (subjectSnapshot, error) in
//            guard let self = self else { return }
//            guard let subjectDocs = subjectSnapshot?.documents else {
//                print("❌ No subjects found.")
//                return
//            }
//            
//            let sortedSubjectDocs = subjectDocs.sorted { $0.documentID < $1.documentID }
//            
//            for subjectDoc in subjectDocs {
//                
//                if let csmIdArray = csmIds?.components(separatedBy: ","),
//                   !csmIdArray.contains(subjectDoc.documentID) {
//                    continue // skip if it's not in the allowed list
//                }
//                
//                let subjectID = subjectDoc.documentID
//                let subjectName = subjectDoc.get("subject_name") as? String ?? "Unknown Subject"
//                let subjectRef = baseRef.collection("subjects").document(subjectID)
//                let groupRef = subjectRef.collection("groups").document(targetGroupID ?? "")
//                
//                var bucket_available : Int?
//                var bucket_id : Int?
//                var bucket_is_elective : Int?
//                var bucket_rule_max : Int?
//                var bucket_rule_min : Int?
//                
//                groupRef.getDocument { (document, error) in
//                    if let document = document, document.exists {
//                        let data = document.data()
//                        bucket_available = data?["bucket_available"] as? Int ?? 0
//                        bucket_id = data?["bucket_id"] as? Int ?? 0
//                        bucket_is_elective = data?["bucket_is_elective"] as? Int ?? 0
//                        bucket_rule_max = data?["bucket_rule_max"] as? Int ?? 0
//                        bucket_rule_min = data?["bucket_rule_min"] as? Int ?? 0
//                        
//                    } else {
//                        print("Document does not exist or error: \(error?.localizedDescription ?? "")")
//                    }
//                }
//                
//                // Fetch sections under this group
//                groupRef.collection("sections").getDocuments { sectionSnapshot, error in
//                    guard let sectionDocs = sectionSnapshot?.documents else {
//                        print("⚠️ No sections in group \(self.targetGroupID ?? "") of subject \(subjectName)")
//                        return
//                    }
//                    
//                    var allFaculty = [ChooseFaulty]()
//                    let dispatchGroup = DispatchGroup()
//                    
//                    for sectionDoc in sectionDocs {
//                        let sectionID = sectionDoc.documentID
//                        let sectionName = sectionDoc.get("section_name") as? String ?? ""
//                        let totalSlots = sectionDoc.get("band_1_total_slots") as? Int ?? 0
//                        let bandOccupiedSlots = sectionDoc.get("band_1_occupied_slots") as? Int ?? 0
//                        let occupiedSlots = sectionDoc.get("occupied_slots") as? Int ?? 0
//                        let facultyName = sectionDoc.get("faculty_names") as? String ?? ""
//                        let facultyID = sectionDoc.get("faculty_ids") as? String ?? ""
//                        
//                        var key : String?
//                        
//                        if bucket_available == 1 {
//                            key = "\(subjectID)"
//                        }else{
//                            key = "\(sectionID)_\(subjectID)_\(UserDefaults.standard.performanceBand ?? 1)"
//                        }
//                        
//                        let model = ChooseFaulty(facultyName: facultyName,facultyID: facultyID, slots: totalSlots - bandOccupiedSlots,occupiedSlots: occupiedSlots,bandOccupiedSlots: bandOccupiedSlots, sectionId: sectionID,sectionName: sectionName,redis_key: key)
//                        allFaculty.append(model)
//                        
//                    }
//                    
//                    // Once all faculty loaded, build subject model
//                    dispatchGroup.notify(queue: .main) {
//                        let subjectModel = SubjectsList(subjects: subjectName,subjectId: subjectID, faulty: allFaculty, isexpend: false,isEntrolled: false,bucket_available:bucket_available, bucket_id: bucket_id,bucket_is_elective: bucket_is_elective,bucket_rule_max:bucket_rule_max, bucket_rule_min: bucket_rule_min)
//                        self.subjectsList.append(subjectModel)
//                        print(self.subjectsList)
//                        
//                        self.getAllData()
//                    }
//                }
//            }
//        }
//    }
    
//    func fetchSubjectsFilteredByGroup() {
//        
//        subjectsList.removeAll()
//        ProgressView.shared.showProgressView()
//        
//        let baseRef = db.collection("course_registration_subjects").document(academicID ?? "")
//        
//        baseRef.collection("subjects").getDocuments { [weak self] (subjectSnapshot, error) in
//            guard let self = self else { return }
//            guard let subjectDocs = subjectSnapshot?.documents else {
//                print("❌ No subjects found.")
//                ProgressView.shared.hideProgressView()
//                return
//            }
//            
//            let sortedSubjectDocs = subjectDocs.sorted { $0.documentID < $1.documentID }
//            
//            for subjectDoc in sortedSubjectDocs {
//                
//                if let csmIdArray = csmIds?.components(separatedBy: ","),
//                   !csmIdArray.contains(subjectDoc.documentID) {
//                    continue
//                }
//                
//                let subjectID = subjectDoc.documentID
//                let subjectName = subjectDoc.get("subject_name") as? String ?? "Unknown Subject"
//                let subjectRef = baseRef.collection("subjects").document(subjectID)
//                let groupRef = subjectRef.collection("groups").document(targetGroupID ?? "")
//                
//                let outerGroup = DispatchGroup()
//                outerGroup.enter()
//                
//                var bucket_available: Int = 0
//                var bucket_id: String = ""
//                var bucket_is_elective: Int = 0
//                var bucket_rule_max: Int = 0
//                var bucket_rule_min: Int = 0
//                
//                groupRef.getDocument { (document, error) in
//                    if let document = document, document.exists {
//                        let data = document.data()
//                        bucket_available = data?["bucket_available"] as? Int ?? 0
//                        bucket_id = data?["bucket_id"] as? String ?? "0"
//                        bucket_is_elective = data?["bucket_is_elective"] as? Int ?? 0
//                        bucket_rule_max = data?["bucket_rule_max"] as? Int ?? 0
//                        bucket_rule_min = data?["bucket_rule_min"] as? Int ?? 0
//                    } else {
//                        print("⚠️ Group doc error for \(subjectName): \(error?.localizedDescription ?? "nil")")
//                        ProgressView.shared.hideProgressView()
//                    }
//                    outerGroup.leave()
//                }
//                
//                outerGroup.notify(queue: .main) {
//                    groupRef.collection("sections").getDocuments { sectionSnapshot, error in
//                        guard let sectionDocs = sectionSnapshot?.documents else {
//                            print("⚠️ No sections in group \(self.targetGroupID ?? "") of subject \(subjectName)")
//                            return
//                        }
//                        
//                        var allFaculty = [ChooseFaulty]()
//                        
//                        for sectionDoc in sectionDocs {
//                            let sectionID = sectionDoc.documentID
//                            let sectionName = sectionDoc.get("section_name") as? String ?? ""
//                            let totalSlots = sectionDoc.get("band_1_total_slots") as? Int ?? 0
//                            let bandOccupiedSlots = sectionDoc.get("band_1_occupied_slots") as? Int ?? 0
//                            let occupiedSlots = sectionDoc.get("occupied_slots") as? Int ?? 0
//                            let facultyName = sectionDoc.get("faculty_names") as? String ?? ""
//                            let facultyID = sectionDoc.get("faculty_ids") as? String ?? ""
//                            
//                            let key: String
//                            if bucket_available == 1 {
//                                key = "\(subjectID)"
//                            } else {
//                                key = "\(sectionID)_\(subjectID)_\(UserDefaults.standard.performanceBand ?? 1)"
//                            }
//                            
//                            let model = ChooseFaulty(
//                                facultyName: facultyName,
//                                facultyID: facultyID,
//                                slots: totalSlots - bandOccupiedSlots,
//                                occupiedSlots: occupiedSlots,
//                                bandOccupiedSlots: bandOccupiedSlots,
//                                sectionId: sectionID,
//                                sectionName: sectionName,
//                                redis_key: key
//                            )
//                            allFaculty.append(model)
//                        }
//                        
//                        let subjectModel = SubjectsList(
//                            subjects: subjectName,
//                            subjectId: subjectID,
//                            faulty: allFaculty,
//                            isexpend: false,
//                            isEntrolled: false,
//                            bucket_available: bucket_available,
//                            bucket_id: bucket_id,
//                            bucket_is_elective: bucket_is_elective,
//                            bucket_rule_max: bucket_rule_max,
//                            bucket_rule_min: bucket_rule_min
//                        )
//                        
//                        self.subjectsList.append(subjectModel)
//                        self.getAllData()
//                        
//                        self.startTimer()
//                    }
//                }
//            }
//        }
//    }
    
    func fetchSubjectsFilteredByGroup() {
        
        subjectsList.removeAll()
        ProgressView.shared.showProgressView()
        
        let baseRef = db.collection("course_registration_subjects").document(academicID ?? "")
        
        baseRef.collection("subjects").getDocuments { [weak self] (subjectSnapshot, error) in
            // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
            // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
            // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
            // same instance. The legacy app left the default (main), so its completions could
            // touch UIKit directly — here that crashes with "Modifications to the layout engine
            // must not be performed from a background thread". Hop to main for the whole body.
            DispatchQueue.main.async {
                guard let self = self else { return }
                guard let subjectDocs = subjectSnapshot?.documents else {
                    print("❌ No subjects found.")
                    ProgressView.shared.hideProgressView()
                    return
                }
            
                let sortedSubjectDocs = subjectDocs.sorted { $0.documentID < $1.documentID }
            
                for subjectDoc in sortedSubjectDocs {
                
                    if let csmIdArray = self.csmIds?.components(separatedBy: ","),
                       !csmIdArray.contains(subjectDoc.documentID) {
                        continue
                    }
                
                    let student_ids = subjectDoc.get("student_ids") as? String ?? ""
                    let studentIdArray = student_ids.components(separatedBy: ",")
                    if studentIdArray.contains("\(UserManager.shared.session?.userId ?? 0)") {
                        continue
                    }
                
                    let subjectID = subjectDoc.documentID
                    let subjectName = subjectDoc.get("subject_name") as? String ?? "Unknown Subject"
                    let subjectRef = baseRef.collection("subjects").document(subjectID)
                    let groupRef = subjectRef.collection("groups").document(self.targetGroupID ?? "")
                
                    let outerGroup = DispatchGroup()
                    outerGroup.enter()
                
                    var bucket_available: Int = 0
                    var bucket_id: String = ""
                    var bucket_is_elective: Int = 0
                    var bucket_rule_max: Int = 0
                    var bucket_rule_min: Int = 0
                    var group_slots: Int = 0
                    var group_id: String = ""
                    var section_selection: String = ""
                
                    groupRef.getDocument { (document, error) in
                        // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
                    // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
                    // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
                    // same instance. The legacy app left the default (main), so its completions could
                    // touch UIKit directly — here that crashes with "Modifications to the layout engine
                    // must not be performed from a background thread". Hop to main for the whole body.
                        DispatchQueue.main.async {
                            if let document = document, document.exists {
                                let data = document.data()
                                bucket_available = data?["bucket_available"] as? Int ?? 0
                                bucket_id = data?["bucket_id"] as? String ?? "0"
                                bucket_is_elective = data?["bucket_is_elective"] as? Int ?? 0
                                bucket_rule_max = data?["bucket_rule_max"] as? Int ?? 0
                                bucket_rule_min = data?["bucket_rule_min"] as? Int ?? 0
                                group_slots = data?["group_slots"] as? Int ?? 0
                                group_id = data?["group_id"] as? String ?? "0"
                                section_selection = data?["section_selection"] as? String ?? ""
                            } else {
                                print("⚠️ Group doc error for \(subjectName): \(error?.localizedDescription ?? "nil")")
                                ProgressView.shared.hideProgressView()
                            }
                            outerGroup.leave()
                        }
                    }
                
                    outerGroup.notify(queue: .main) {
                        groupRef.collection("sections").getDocuments { sectionSnapshot, error in
                            // PORT EDIT (threading): Firestore callbacks land on a BACKGROUND queue in this
                        // app. @react-native-firebase sets `settings.dispatchQueue` to its own serial queue
                        // on the shared FIRFirestore instance (RNFBFirestoreCommon.m), and this pod uses that
                        // same instance. The legacy app left the default (main), so its completions could
                        // touch UIKit directly — here that crashes with "Modifications to the layout engine
                        // must not be performed from a background thread". Hop to main for the whole body.
                            DispatchQueue.main.async {
                                guard let sectionDocs = sectionSnapshot?.documents else {
                                    print("⚠️ No sections in group \(self.targetGroupID ?? "") of subject \(subjectName)")
                                    return
                                }
                        
                                var allFaculty = [ChooseFaulty]()
                        
                                for sectionDoc in sectionDocs {
                                    let sectionID = sectionDoc.documentID
                                    let sectionName = sectionDoc.get("section_name") as? String ?? ""
                                    let totalSlots = sectionDoc.get("band_1_total_slots") as? Int ?? 0
                                    let bandOccupiedSlots = sectionDoc.get("band_1_occupied_slots") as? Int ?? 0
                                    let occupiedSlots = sectionDoc.get("occupied_slots") as? Int ?? 0
                                    let facultyName = sectionDoc.get("faculty_names") as? String ?? ""
                                    let facultyID = sectionDoc.get("faculty_ids") as? String ?? ""
                            
                                    let key: String
                                    if bucket_available == 1 && bucket_is_elective == 0  {
                                        if group_slots > 0 {
                                            key = "\(subjectID)_\(group_id)"
                                        }else {
                                            key = "\(subjectID)"
                                        }
                                    } else {
                                        key = "\(sectionID)_\(subjectID)_\(UserDefaults.standard.performanceBand ?? 1)"
                                    }
                            
                                    let model = ChooseFaulty(
                                        facultyName: facultyName,
                                        facultyID: facultyID,
                                        slots: totalSlots - bandOccupiedSlots,
                                        occupiedSlots: occupiedSlots,
                                        bandOccupiedSlots: bandOccupiedSlots,
                                        sectionId: sectionID,
                                        sectionName: sectionName,
                                        redis_key: key
                                    )
                                    allFaculty.append(model)
                                }
                        
                                let sectionOrder = section_selection.components(separatedBy: ",")

                                allFaculty = self.reorderFaculty(
                                    original: allFaculty,
                                    sectionOrder: sectionOrder
                                )
                        
                                let subjectModel = SubjectsList(
                                    subjects: subjectName,
                                    subjectId: subjectID,
                                    faulty: allFaculty,
                                    isexpend: false,
                                    isEntrolled: false,
                                    bucket_available: bucket_available,
                                    bucket_id: bucket_id,
                                    bucket_is_elective: bucket_is_elective,
                                    bucket_rule_max: bucket_rule_max,
                                    bucket_rule_min: bucket_rule_min,
                                    section_selection: section_selection
                                )
                        
                                self.subjectsList.append(subjectModel)
                                self.getAllData()
                                self.startTimer()
                            }
                        }
                    }
                }
            }
        }
    }
    
    func reorderFaculty(
        original: [ChooseFaulty],
        sectionOrder: [String]
    ) -> [ChooseFaulty] {

        // Preserve original index
        let indexed = original.enumerated().map { ($0.offset, $0.element) }

        // Fast lookup
        let orderMap = Dictionary(
            uniqueKeysWithValues: sectionOrder.enumerated().map { ($0.element, $0.offset) }
        )

//        let aOrder = orderMap[a.1.sectionId]
//        let bOrder = orderMap[b.1.sectionId]

        let sorted = indexed.sorted { a, b in
            guard let aSectionId = a.1.sectionId, let bSectionId = b.1.sectionId else {
                // If either sectionId is nil, preserve the original order
                return a.0 < b.0
            }
            let aOrder = orderMap[aSectionId]
            let bOrder = orderMap[bSectionId]
            switch (aOrder, bOrder) {
            case let (i?, j?):
                return i < j
            case (_?, nil):
                return true
            case (nil, _?):
                return false
            default:
                return a.0 < b.0
            }
        }

        return sorted.map { $0.1 }
    }

    
    func startTimer() {
            // Stop if already running
            stopTimer()
            
            // Start new timer
            timer = Timer.scheduledTimer(withTimeInterval: 5.0, repeats: true) { [weak self] _ in
                self?.getAllData()
            }
        }
    
    func stopTimer() {
            if let t = timer {
                t.invalidate()
                timer = nil
            }
        }
    
    func getAllData()  {
        
        var redis_key = ""
        
        for sub in subjectsList {
            for sec in sub.faulty {
                if let key = sec.redis_key {
                    redis_key += "\(key),"
                }
            }
        }
        
        let perams : [String : Any] = [
            "redis_key" : redis_key
            ]
        
        WebServices.shared.apiGetWithoutToken(serviceName:APIs.getCourseRegistrationCacheData, parameters:perams)
        { [self] (response) in
            switch(response.result) {
            case .success(_):
                let dic = response.result.value as? NSDictionary
                if dic != nil{
                    if (dic?["statusCode"] as? Int) == 200 {
                        let getModel = response.data.flatMap { try? JSONDecoder().decode(CRCacheData.self, from: $0) }
                        
//                        subjectsList.sort {
//                            (Int($0.subjectId ?? "") ?? 0) < (Int($1.subjectId ?? "") ?? 0)
//                        }
                        
                        let mappingOrder = csmIds?.components(separatedBy: ",")

                        subjectsList.sort {
                            let firstIndex = mappingOrder?.firstIndex(of: $0.subjectId ?? "0")
                            let secondIndex = mappingOrder?.firstIndex(of: $1.subjectId ?? "0")

                            switch (firstIndex, secondIndex) {
                            case let (a?, b?): return a < b            // both found → compare order
                            case (_?, nil):     return true            // first found, second not → first before
                            case (nil, _?):     return false           // second found, first not → second before
                            case (nil, nil):    return false           // both not found → keep original order
                            }
                        }
                        
                        for i in 0..<subjectsList.count {
                            for j in 0..<subjectsList[i].faulty.count {
                                let key = subjectsList[i].faulty[j].redis_key ?? ""
                                if let newSlot = getModel?.data?[key] {
                                    subjectsList[i].faulty[j].slots = newSlot
                                }
                            }
                        }
                        
                        let groupedSubjects = groupSubjectsForUI(from: subjectsList)
                        subjectsListbucket = groupedSubjects
                        
                        self.tableView.reloadData()
                        self.tableView.layoutIfNeeded()
                        self.tableView_height.constant = self.tableView.contentSize.height
                        
                    }
                }
                ProgressView.shared.hideProgressView()
                break
            case .failure(_):
                let error = response.result.error as NSError?
                print("error " + (error?.localizedDescription ?? "unknown"))
                ProgressView.shared.hideProgressView()
                ShowAlertMessage(ErrorMessage:error?.localizedDescription ?? kSomethingWentWrong, title:kError, view:self)
                break
            }
        }
        
    }
    
    
//    func groupSubjectsForUI(from subjectsList: [SubjectsList]) -> [GroupOfSubjectWithSections] {
//        var result: [GroupOfSubjectWithSections] = []
//        
//        // 1. Group where bucket_available == 1 && bucket_id != 0
//        let groupableSubjects = subjectsList.filter { $0.bucket_available == 1 && ($0.bucket_id ?? "0") != "0" }
//        let grouped = Dictionary(grouping: groupableSubjects) { $0.bucket_id ?? "-1" }
//
//        // Append grouped items
//        for (bucketId, subjects) in grouped {
//            result.append(GroupOfSubjectWithSections(bucketId: bucketId, subjects: subjects))
//        }
//
//        // 2. Add non-groupable items as single-entry groups
//        let ungroupedSubjects = subjectsList.filter { $0.bucket_available != 1 || ($0.bucket_id ?? "0") == "0" }
//        for subject in ungroupedSubjects {
//            result.append(GroupOfSubjectWithSections(bucketId: subject.bucket_id ?? "0", subjects: [subject]))
//        }
//        
//        return result
//    }
    
    func groupSubjectsForUI(from subjectsList: [SubjectsList]) -> [GroupOfSubjectWithSections] {
        var result: [GroupOfSubjectWithSections] = []
        var seenBucketIds: [String] = []
        var grouped: [String: [SubjectsList]] = [:]
        
        // 1. Group where bucket_available == 1 && bucket_id != 0
        for subject in subjectsList {
            if subject.bucket_available == 1, let bucketId = subject.bucket_id, bucketId != "0" {
                if grouped[bucketId] == nil {
                    grouped[bucketId] = []
                    seenBucketIds.append(bucketId) // preserve insertion order
                }
                grouped[bucketId]?.append(subject)
            }
        }
        
        // Append grouped items in original order
        for bucketId in seenBucketIds {
            if let subjects = grouped[bucketId] {
                result.append(GroupOfSubjectWithSections(bucketId: bucketId, subjects: subjects))
            }
        }
        
        // 2. Add non-groupable items as single-entry groups (preserves order from subjectsList)
        for subject in subjectsList {
            if subject.bucket_available != 1 || (subject.bucket_id ?? "0") == "0" {
                result.append(GroupOfSubjectWithSections(
                    bucketId: subject.bucket_id ?? "0",
                    bucket_rule_min: 1,
                    bucket_rule_max: 1,
                    subjects: [subject]
                ))
            }
        }
        
        return result
    }

    
    
    @IBAction func bback(_ sender: Any) {
        self.navigationController?.popViewController(animated: true)
    }
    
    @IBAction func benroll(_ sender: Any) {
        
        print(subjectsList)
        
        let storyBoard : UIStoryboard = UIStoryboard(name: "CourseRegistration", bundle:nil)
        let nextViewController = storyBoard.instantiateViewController(withIdentifier: "CourseRegChooseFaultyVC") as! CourseRegChooseFaultyVC
        nextViewController.endTime = endTime
        nextViewController.targetGroupID = targetGroupID
        nextViewController.GroupName = GroupName
        nextViewController.csmIds = csmIds
        nextViewController.divisionID = divisionID
        nextViewController.courseRegistrationData = courseRegistrationData
        self.navigationController?.pushViewController(nextViewController, animated: true)
    }
    
    func startCountdownTimer(timerLabel: UILabel, endTimeString: String) {
        let dateFormatter = DateFormatter()
        dateFormatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
        
        guard let endTime = dateFormatter.date(from: endTimeString) else {
            print("Invalid end time format.")
            return
        }
        
        let currentTime = Date()
        let remainingTimeInterval = endTime.timeIntervalSince(currentTime)
        
        if remainingTimeInterval <= 0 {
            print("End time has already passed.")
            timerLabel.text = "00:00:00"
            return
        }
        
        countdownTimer = Timer.scheduledTimer(withTimeInterval: 1.0, repeats: true) { [weak self] timer in
            self?.updateCountdown(endTime: endTime, timerLabel: timerLabel)
        }
    }
    
    func updateCountdown(endTime: Date, timerLabel: UILabel) {
        let currentTime = Date()
        let remainingTimeInterval = endTime.timeIntervalSince(currentTime)
        
        if remainingTimeInterval <= 0 {
            countdownTimer?.invalidate()
            timerLabel.text = "00:00:00"
            return
        }
        
        let totalSeconds = Int(remainingTimeInterval)
        let days = totalSeconds / 86400
        let hours = (totalSeconds % 86400) / 3600
        let minutes = (totalSeconds % 3600) / 60
        let seconds = totalSeconds % 60
        
        // Format the label based on day count
        if days > 1 {
            timerLabel.text = String(format: "%d days %02d:%02d:%02d", days, hours, minutes, seconds)
        } else if days == 1 {
            timerLabel.text = String(format: "1 day %02d:%02d:%02d", hours, minutes, seconds)
        } else {
            timerLabel.text = String(format: "%02d:%02d:%02d", hours, minutes, seconds)
        }
    }
}

extension CourseRegGroupItemVC:UITableViewDataSource,UITableViewDelegate {
func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int {
    return  subjectsListbucket.count
}

    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        
        let subjectsListCount = subjectsListbucket[indexPath.row].subjects ?? []
        
        if subjectsListCount.count > 1 {
            let cell = self.tableView.dequeueReusableCell(withIdentifier: "CourseRegSectionGroupItemTableVC", for: indexPath) as! CourseRegSectionGroupItemTableVC
            cell.tag = 0
            cell.ltitle.text = GroupName
            cell.isEnrollType = 1
            cell.subjectsList = subjectsListbucket[indexPath.row].subjects ?? []
            if indexPath.row == 0 {
                cell.vtitle.isHidden = false
            }else {
                cell.vtitle.isHidden = true
            }
            cell.applyCornerRadius()
            cell.tableView_height.constant = CGFloat.greatestFiniteMagnitude
            cell.tableView.reloadData()
            cell.tableView.layoutIfNeeded()
            cell.tableView_height.constant = cell.tableView.contentSize.height
            //        cell.lslotsClosed.isHidden = true
            
            
            //    cell.tableView_height.constant = CGFloat.greatestFiniteMagnitude
            //    cell.tableView.reloadData(completion: {
            //        cell.tableView.layoutIfNeeded()
            //        cell.tableView_height.constant = cell.tableView.contentSize.height
            //    })
            
            return cell
        }else {
            let subjectsArray = self.subjectsListbucket[indexPath.row].subjects?.first
            let cell = self.tableView.dequeueReusableCell(withIdentifier: "CourseRegGroupItemTableVC", for: indexPath) as! CourseRegGroupItemTableVC
            cell.tag = 0
            cell.ltitle.text = GroupName
            cell.faulty =  subjectsArray?.faulty ?? []
            cell.lsubTitle.text = subjectsArray?.subjects ?? ""
            if indexPath.row == 0 {
                cell.vtitle.isHidden = false
                cell.lline.isHidden = true
            }else {
                cell.vtitle.isHidden = true
                cell.lline.isHidden = false
            }
            
            cell.vtitle.isHidden = true
            cell.bcheck.isHidden = true
            
            cell.tableView_height.constant = CGFloat.greatestFiniteMagnitude
            cell.tableView.reloadData()
            cell.tableView.layoutIfNeeded()
            cell.tableView_height.constant = cell.tableView.contentSize.height
            cell.lslotsClosed.isHidden = true
            
            return cell
        }
    }

func tableView(_ tableView: UITableView, heightForRowAt indexPath: IndexPath) -> CGFloat {
    return UITableView.automaticDimension
}
    
    func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
       
    }

}

struct CRSubject {
    let id: String
    let csmID: String
    let name: String
    let code: String?
    let department: String
    let groupName: String
    let groupID: String
    let divisionName: String
    let divisionID: String
    let optional: Int?

    init?(document: DocumentSnapshot) {
        guard let data = document.data(),
              let csmID = data["csm_id"] as? String,
              let name = data["subject_name"] as? String,
              let department = data["department_name"] as? String,
              let groupName = data["group_name"] as? String,
              let groupID = data["group_id"] as? String,
              let divisionName = data["division_name"] as? String,
              let divisionID = data["div_id"] as? String else {
            print("❌ Invalid subject document: \(document.documentID)")
            return nil
        }

        self.id = document.documentID
        self.csmID = csmID
        self.name = name
        self.code = data["subject_code"] as? String
        self.department = department
        self.groupName = groupName
        self.groupID = groupID
        self.divisionName = divisionName
        self.divisionID = divisionID
        self.optional = data["optional"] as? Int
    }
}



struct CRSection {
    let id: String
    let sectionName: String
    let totalSlots: Int
    let occupiedSlots: Int
    let band1TotalSlots: Int
    let band1OccupiedSlots: Int
    let band2TotalSlots: Int
    let band2OccupiedSlots: Int
    let band3TotalSlots: Int
    let band3OccupiedSlots: Int

    init?(document: DocumentSnapshot) {
        guard let data = document.data(),
              let sectionName = data["section_name"] as? String,
              let totalSlots = data["total_slots"] as? Int,
              let occupiedSlots = data["occupied_slots"] as? Int,
              let band1TotalSlots = data["band_1_total_slots"] as? Int,
              let band1OccupiedSlots = data["band_1_occupied_slots"] as? Int,
              let band2TotalSlots = data["band_2_total_slots"] as? Int,
              let band2OccupiedSlots = data["band_2_occupied_slots"] as? Int,
              let band3TotalSlots = data["band_3_total_slots"] as? Int,
              let band3OccupiedSlots = data["band_3_occupied_slots"] as? Int
        else {
            return nil
        }

        self.id = document.documentID
        self.sectionName = sectionName
        self.totalSlots = totalSlots
        self.occupiedSlots = occupiedSlots
        self.band1TotalSlots = band1TotalSlots
        self.band1OccupiedSlots = band1OccupiedSlots
        self.band2TotalSlots = band2TotalSlots
        self.band2OccupiedSlots = band2OccupiedSlots
        self.band3TotalSlots = band3TotalSlots
        self.band3OccupiedSlots = band3OccupiedSlots
    }
}

struct CRFaculty {
    let id: String
    let facultyName: String

    init?(document: DocumentSnapshot) {
        guard let data = document.data(),
              let facultyName = data["faculty_name"] as? String else {
            return nil
        }

        self.id = document.documentID
        self.facultyName = facultyName
    }
}

// MARK: - Welcome
struct CRCacheData: Codable {
    let statusCode: Int?
    let data: [String: Int]?
}

