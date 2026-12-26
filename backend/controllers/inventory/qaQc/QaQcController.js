const { where } = require("sequelize");
const { createLogEntry } = require("../../../helper/createLogEntry");
const { getISTDateTime } = require("../../../helper/dateTimeHelper");
const {
  createNotificationByRoleId
} = require("../../../helper/SendNotification");
const db = require("../../../models");

const {
  RawMaterial,
  PmRawMaterial,
  RawMaterialQcResult,
  GrnEntry,
  PmQcResult,
  Qcbatch,
  Notification,
  BmrRecordsModel,
  Formula,
  ProductFormulaSpecification,
  Finishing,
  User,
  QcReportItem,
  RmCode,
  PmCode,
  GuardEntry,
  FinishQty
} = db;
const { Op } = require("sequelize");

// Update Guard Entry

exports.approveOrRejectGrnEntry = async (req, res, next) => {
  const { id } = req.params;
  const { status, remark = "" } = req.body;

  const user_id = req.admin.id;

  try {
    const entry = await GrnEntry.findByPk(id);
    if (!entry) {
      const error = new Error("GRN Entry not found");
      error.status = 404;
      return next(error);
    }

    const user = await User.findByPk(user_id);
    const username = user?.username || "Unknown User";

    // ✅ Final status (PM auto-approve)
    const finalStatus = entry.type === "pm" ? "APPROVED" : status;

    await entry.update({
      qa_qc_status: finalStatus,
      remarks: remark || null,
      pm_approve_by: entry.type === "pm" ? user_id : null
    });

    /* ---------------- LOG ---------------- */
    const { entry_date, entry_time } = getISTDateTime();

    await createLogEntry({
      user_id,
      message: `QA/QC status set to "${finalStatus}" by ${username} on ${entry_date} at ${entry_time}.`
    });

    /* ---------------- NOTIFICATION ---------------- */
    let notificationTitle = "Store Entry Updated";
    let notificationMessage = `Store Entry has been updated.`;
    let responseMessage = "Store Entry updated successfully.";

    if (finalStatus === "APPROVED") {
      notificationTitle = "Store Entry Approved";
      notificationMessage = "Store Entry has been approved.";
      responseMessage = "Store Entry approved successfully.";
    }

    if (finalStatus === "REJECTED") {
      notificationTitle = "Store Entry Rejected";
      notificationMessage = `Store Entry has been rejected. Reason: ${
        remark || "No reason provided"
      }.`;
      responseMessage = "Store Entry rejected successfully.";
    }

    if (finalStatus === "HOLD") {
      notificationTitle = "Store Entry On Hold";
      notificationMessage = "Store Entry has been put on hold.";
      responseMessage = "Store Entry put on hold successfully.";
    }

    await createNotificationByRoleId({
      title: notificationTitle,
      message: notificationMessage,
      link: "inventory/store",
      role_id: 2
    });

    return res.status(200).json({
      message: responseMessage,
      data: entry
    });
  } catch (error) {
    next(error);
  }
};

exports.getRawmaterial = async (req, res, next) => {
  const { id, qcId, status } = req.params;
  try {
    if (status == "pm") {
      const rawMaterial = await PmRawMaterial.findAll({
        where: {
          pm_id: id
        },
        include: [
          {
            model: PmQcResult,
            where: {
              qc_id: qcId
            },
            as: "pmresult",
            required: false,
            include: [
              {
                model: User,
                as: "testedBy",
                required: false
              }
            ]
          }
        ]
      });
      res.status(200).json(rawMaterial);
    } else {
      const rawMaterial = await RawMaterial.findAll({
        where: {
          rm_code: id
        },
        include: [
          {
            model: RawMaterialQcResult,
            where: {
              qc_id: qcId
            },
            as: "qc_results",
            required: false,
            include: [
              {
                model: User,
                as: "testedBy",
                required: false
              }
            ]
          }
        ]
      });
      res.status(200).json(rawMaterial);
    }
  } catch (error) {
    next(error);
  }
};

exports.viewQcReport = async (req, res, next) => {
  const { id } = req.params;
  try {
    const exists = await Qcbatch.findOne({
      where: { id: id },
      include: [
        {
          model: QcReportItem,
          as: "items"
        }
      ]
    });

    if (!exists) {
      return res.status(404).json({ message: "Batch not found" });
    }

    const formulaData = await Formula.findOne({
      where: {
        product_type: exists.product_name
      },
      include: [
        {
          model: ProductFormulaSpecification,
          as: "specification"
        }
      ]
    });

    return res.json({
      batch: exists,
      formula: formulaData
    });
  } catch (error) {
    next(error);
  }
};

exports.createQcReport = async (req, res, next) => {
  const transaction = await Qcbatch.sequelize.transaction();

  try {
    const { qc_id, mol_weight, data } = req.body;
    const id = qc_id;
    if (!Array.isArray(data) || data.length === 0) {
      const error = new Error("Add at least one QC parameter and its result before submitting the report.");
      error.status = 400;
      throw error;
    }
    if (data.some((item) => !String(item.test ?? "").trim() || !String(item.result ?? "").trim())) {
      const error = new Error("Every QC parameter must have a name and a result before submitting the report.");
      error.status = 400;
      throw error;
    }

    // 🔹 1️⃣ Check batch exists
    // Serialize report submissions for this batch. Without the row lock, two
    // overlapping requests can both observe no report items and insert a full
    // duplicate set before either transaction commits.
    const batch = await Qcbatch.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE
    });

    if (!batch) {
      throw new Error("QC Batch not found");
    }

    // 🔹 2️⃣ Update Batch (Always update header fields)
    await batch.update(
      {
        mol_weight
      },
      { transaction }
    );

    // 🔹 3️⃣ Check if items already exist
    const existingItems = await QcReportItem.findAll({
      where: { report_id: qc_id },
      transaction
    });

    if (existingItems.length > 0) {
      // 🔥 UPDATE MODE
      await QcReportItem.destroy({
        where: { report_id: qc_id },
        transaction
      });
    }

    // 🔹 4️⃣ Insert new items (works for both create & update)
    const items = data.map((item) => ({
      report_id: qc_id,
      test: item.test,
      specification: item.specification,
      result: item.result,
      user_id: req.admin.id
    }));

    await QcReportItem.bulkCreate(items, { transaction });

    await transaction.commit();

    return res.status(200).json({
      success: true,
      message:
        existingItems.length > 0
          ? "QC Report updated successfully"
          : "QC Report created successfully"
    });
  } catch (error) {
    await transaction.rollback();
    next(error);
  }
};

exports.getAllRawMaterials = async (req, res, next) => {
  try {
    const rawMaterials = await RawMaterial.findAll({
      // order: [['created_at', 'DESC']] // Optional: latest first
    });
    res.status(200).json({
      message: "All raw materials fetched successfully.",
      data: rawMaterials
    });
  } catch (error) {
    next(error);
  }
};

exports.saveReportresult = async (req, res, next) => {
  const { data, qc_id, code, qcRef, type } = req.body;

  try {
    const { entry_date } = getISTDateTime();

    if (!qc_id || !Array.isArray(data)) {
      return res.status(400).json({ message: "Invalid payload" });
    }

    const entry = await GrnEntry.findByPk(qc_id);

    if (!entry) {
      const error = new Error("Grn Entry not found");
      error.status = 404;
      return next(error);
    }

    // update qc reference
    await entry.update({ qc_ref: qcRef });

    for (const item of data) {
      let rawMaterialId = item.raw_material_id;

      /** =========================
       * CREATE RAW MATERIAL IF EMPTY
       ========================== */
      if (!rawMaterialId) {
        const rawMaterialPayload = {
          test: item.test,
          limit: item.limit,
          type: item.type
        };

        if (type === "pm") {
          rawMaterialPayload.pm_code = code;
        } else {
          rawMaterialPayload.rm_code = code;
        }

        const newRawMaterial = await RawMaterial.create(rawMaterialPayload);
        rawMaterialId = newRawMaterial.id;
      }

      /** =========================
       * INSERT QC RESULT
       ========================== */
      const qcPayload = {
        qc_id,
        test_date: entry_date,
        result_value: item.result,
        tested_by: req.admin.id,
        type: item.type
      };

      if (type === "pm") {
        qcPayload.pm_id = rawMaterialId;
        await PmQcResult.create(qcPayload);
      } else {
        qcPayload.rm_id = rawMaterialId;
        await RawMaterialQcResult.create(qcPayload);
      }
    }

    res.status(200).json({
      message: "QC Result saved successfully",
      data: entry
    });
  } catch (error) {
    next(error);
  }
};

exports.report = async (req, res, next) => {
  const { qc_id } = req.params;
  try {
    const grnEntry = await GrnEntry.findByPk(qc_id);

    if (!grnEntry) {
      const error = new Error("Grn Entry not found");
      error.status = 404;
      return next(error);
    }

    const rawmaterial = await RawMaterialQcResult.findOne({ where: { qc_id } });

    if (!rawmaterial) {
      console.log("No RawMaterialQcResult found for this qc_id");
      return;
    }

    // 2. Get rm_id from that result
    const rmId = rawmaterial.rm_id;

    // 3. First get the rm_code using rmId
    const rawMaterialEntry = await RawMaterial.findOne({
      where: { id: rmId }
    });

    if (!rawMaterialEntry) {
      console.log("No RawMaterial found for this rm_id");
      return;
    }
    const rmCode = rawMaterialEntry?.rm_code;

    let rawMaterialData = null;
    if (rmCode) {
      rawMaterialData = await RawMaterial.findAll({
        where: { rm_code: rmCode },
        include: [
          {
            model: RawMaterialQcResult,
            as: "qc_results",
            where: { qc_id }, // Only include QC results with matching qc_id
            required: true
          }
        ],
        logging: console.log
      });

      if (!rawMaterialData) {
        console.warn(`No raw_material found for rm_code = '${rm_code}'`);
      }
    }

    res.status(200).json({
      message: "QC Result fetched successfully",
      grn_entry: grnEntry,
      raw_material: rawMaterialData
    });
  } catch (error) {
    next(error);
  }
};

exports.getQcReport = async (req, res, next) => {
  const { id } = req.params;
  try {
    const grnEntry = await GrnEntry.findByPk(id);

    if (!grnEntry) {
      const error = new Error("Grn Entry not found");
      error.status = 404;
      return next(error);
    }

    const rawmaterial = await RawMaterialQcResult.findOne({ where: { id } });

    if (!rawmaterial) {
      console.log("No RawMaterialQcResult found for this qc_id");
      return;
    }

    // 2. Get rm_id from that result
    const rmId = rawmaterial.rm_id;

    // 3. First get the rm_code using rmId
    const rawMaterialEntry = await RawMaterial.findOne({
      where: { id: rmId }
    });

    if (!rawMaterialEntry) {
      console.log("No RawMaterial found for this rm_id");
      return;
    }
    const rmCode = rawMaterialEntry?.rm_code;

    let rawMaterialData = null;
    if (rmCode) {
      rawMaterialData = await RawMaterial.findAll({
        where: { rm_code: rmCode },
        include: [
          {
            model: RawMaterialQcResult,
            as: "qc_results",
            where: { qc_id }, // Only include QC results with matching qc_id
            required: true
          }
        ],
        logging: console.log
      });

      if (!rawMaterialData) {
        console.warn(`No raw_material found for rm_code = '${rm_code}'`);
      }
    }

    res.status(200).json({
      message: "QC Result fetched successfully",
      grn_entry: grnEntry,
      raw_material: rawMaterialData
    });
  } catch (error) {
    next(error);
  }
};

exports.getTestReport = async (req, res, next) => {
  try {
    const { id } = req.params;

    // 🔥 Get GRN Entry
    const grn = await GrnEntry.findOne({
      where: { id },
      attributes: [
        "id",
        "grn_number",
        "pm_approve_by",
        "store_rm_code",
        "store_pm_code",
        "qa_qc_status",
        "grn_date",
        "grn_time",
        "type",
        "quantity",
        "unit"
      ],

      include: [
        {
          model: RmCode,
          as: "rmcode",
          required: false
        },
        {
          model: RmCode,
          as: "rmcode",
          required: false
        },
        {
          model: PmCode,
          as: "pm_code",
          required: false
        },
        {
          model: GuardEntry,
          attributes: ["vehicle_number", "inward_number"],
          as: "guard_entry",
          required: true
        }
      ]
    });

    if (!grn) {
      return res.status(404).json({ message: "GRN not found" });
    }

    let materialData = [];

    if (grn.type === "pm") {
      materialData = await PmRawMaterial.findAll({
        where: {
          pm_id: grn.store_pm_code
        },
        include: [
          {
            model: PmQcResult,
            as: "pmresult",
            required: false,
            where: { qc_id: id },
            include: [
              {
                model: User,
                as: "testedBy",
                required: false
              }
            ]
          }
        ]
      });
    } else {
      materialData = await RawMaterial.findAll({
        where: {
          rm_code: grn.store_rm_code
        },
        include: [
          {
            model: RawMaterialQcResult,
            as: "qc_results",
            required: false,
            where: { qc_id: id },
            include: [
              {
                model: User,
                as: "testedBy",
                required: false
              }
            ]
          }
        ]
      });
    }

    // ✅ Return FULL REPORT DATA
    res.status(200).json({
      grn,
      tests: materialData
    });
  } catch (error) {
    next(error);
  }
};

exports.addQcBatch = async (req, res, next) => {
  const {
    qc_batch_number,
    product_name,
    mfg_date,
    exp_date,
    grade,
    size,
    material_type,
    work_order_no,
    user_id
  } = req.body;

  if (!qc_batch_number) {
    const error = new Error("qc_batch_number is required.");
    error.status = 400;
    return next(error);
  }
  if (!["Export", "Domestic"].includes(material_type)) {
    const error = new Error("material_type must be Export or Domestic.");
    error.status = 400;
    return next(error);
  }

  try {
    // Check uniqueness
    const exists = await Qcbatch.findOne({
      where: { qc_batch_number }
    });

    if (exists) {
      const error = new Error("qc_batch_number already exists.");
      error.status = 400;
      return next(error);
    }

    const newBatch = await Qcbatch.create({
      qc_batch_number,
      product_name,
      mfg_date,
      exp_date,
      grade,
      material_type,
      work_order_no: work_order_no || null,
      size,
      user_id
    });
    const user = await User.findByPk(user_id);
    const username = user ? user.username : "Unknown User";
    const { entry_date, entry_time } = getISTDateTime();

    const logMessage = `QA Batch  entry for Batch Number  ${qc_batch_number} was created by ${username} on ${entry_date} at ${entry_time}.`;

    await createLogEntry({
      user_id,
      message: logMessage
    });

    await createNotificationByRoleId({
      title: "New Batch Number",
      message: "A new batch number has been successfully created.",
      link: "inventory/qc-batch",
      role_id: 5
    });
    await createNotificationByRoleId({
      title: "New Batch Production",
      message:
        "A new batch number has been successfully entered. Please proceed with production.",
      link: "inventory/qc-batch",
      role_id: 6
    });
    res.status(201).json({
      message: "QC Batch created successfully.",
      data: newBatch
    });
  } catch (error) {
    next(error);
  }
};

exports.updateQcBatch = async (req, res, next) => {
  const {
    id,
    qc_batch_number,
    product_name,
    mfg_date,
    exp_date,
    grade,
    size,
    material_type,
    work_order_no,
    user_id
  } = req.body;

  try {
    if (!["Export", "Domestic"].includes(material_type)) {
      const error = new Error("material_type must be Export or Domestic.");
      error.status = 400;
      return next(error);
    }

    // Check if batch exists
    const batch = await Qcbatch.findByPk(id);
    if (!batch) {
      const error = new Error("QC Batch not found.");
      error.status = 404;
      return next(error);
    }

    // Update batch
    await batch.update({
      qc_batch_number,
      product_name,
      mfg_date,
      exp_date,
      grade,
      size,
      material_type,
      work_order_no: work_order_no || null,
      user_id
    });

    // Logging
    const user = await User.findByPk(user_id);
    const username = user ? user.username : "Unknown User";
    const { entry_date, entry_time } = getISTDateTime();

    const logMessage = `QC Batch ${qc_batch_number} was updated by ${username} on ${entry_date} at ${entry_time}.`;
    await createLogEntry({
      user_id,
      message: logMessage
    });

    // Notifications (optional for update)
    await createNotificationByRoleId({
      title: "QC Batch Updated",
      message: `QC Batch ${qc_batch_number} has been updated successfully.`,
      link: "inventory/qc-batch",
      role_id: 5
    });

    res.status(200).json({
      message: "QC Batch updated successfully.",
      data: batch
    });
  } catch (error) {
    next(error);
  }
};

exports.getCompleteBmrandFinish = async (req, res, next) => {
  try {
    // ✅ Step 1: Approved BMR batch_ids
    const bmrRecords = await BmrRecordsModel.findAll({
      attributes: ["batch_id"],
      where: { status: "approved" }
    });

    const batchIds = bmrRecords.map((item) => item.batch_id);

    // ✅ Step 2: Finishing with FinishQty condition
    const finish = await Finishing.findAll({
      where: {
        batch_number: {
          [Op.in]: batchIds
        }
      },
      include: [
        {
          model: FinishQty,
          required: true, // INNER JOIN
          where: {
            finishing_qty: { [Op.gt]: 0 },
            unfinishing_qty: 0
          }
        }
      ],
      order: [["created_at", "DESC"]]
    });

    // ✅ Step 3: Extract Batch Numbers
    const batchId = finish.map((item) => item.batch_number);

    // ✅ Step 4: Fetch QC Batches
    const batches = await Qcbatch.findAll({
      where: {
        id: {
          [Op.in]: batchId
        }
      },
      include: [
        {
          model: QcReportItem,
          as: "items",
          attributes: ["id", "test", "result"],
          required: false
        }
      ],
      order: [["created_at", "DESC"]]
    });

    res.status(200).json({
      message: "QC Batches fetched successfully.",
      data: batches
    });
  } catch (error) {
    next(error);
  }
};

exports.getAllQcBatches = async (req, res, next) => {
  try {
    const batches = await Qcbatch.findAll({
      order: [["created_at", "DESC"]]
    });
    res.status(200).json({
      message: "QC Batches fetched successfully.",
      data: batches
    });
  } catch (error) {
    next(error);
  }
};

exports.deleteQcBatch = async (req, res, next) => {
  const { id } = req.params;
  const { user_id } = req.body;
  try {
    const batch = await Qcbatch.findByPk(id);

    if (!batch) {
      const error = new Error("QC batch not found");
      error.status = 404;
      return next(error);
    }

    const user = await User.findByPk(user_id);
    const username = user ? user.username : "Unknown User";
    const { entry_date, entry_time } = getISTDateTime();

    const logMessage = `QA Batch entry for Batch Number  ${batch?.qc_batch_number} was deleted by ${username} on ${entry_date} at ${entry_time}.`;
    await createLogEntry({
      user_id,
      message: logMessage
    });
    await batch.destroy(); // soft-delete because model has paranoid: true
    res.status(200).json({ message: "QC batch deleted successfully." });
  } catch (error) {
    next(error);
  }
};

// QA / QC Approved

exports.batchStatusChange = async (req, res, next) => {
  const { id } = req.params;
  try {
    const batch = await Qcbatch.findByPk(id);

    if (!batch) {
      return res.status(404).json({ message: "Batch not found" });
    }

    // Toggle status (Approved ↔ Not Approved)
    if (batch.status !== "Approved") {
      const reportItems = await QcReportItem.findAll({
        where: { report_id: id },
        attributes: ["test", "result"]
      });
      const hasCompleteParameters = reportItems.length > 0 && reportItems.every((item) =>
        String(item.test ?? "").trim() && String(item.result ?? "").trim()
      );

      if (!hasCompleteParameters) {
        return res.status(400).json({
          message: "Add at least one QC parameter and its result in Add Report before approving this batch."
        });
      }
    }

    batch.status = batch.status === "Approved" ? "Not Approved" : "Approved";
    await batch.save();

    res.status(200).json({
      message: "Batch status updated successfully",
      batch
    });
  } catch (error) {
    next(error);
  }
};

exports.addRefrenseNumber = async (req, res, next) => {
  const { batch_id, reference_number } = req.body;

  try {
    const id = batch_id;
    const batch = await Qcbatch.findByPk(id);

    if (!batch) {
      return res.status(404).json({ message: "Batch not found" });
    }

    // Save reference number (if provided)
    if (reference_number) {
      batch.reference_number = reference_number;
    }

    await batch.save();

    res.status(200).json({
      message: "Batch updated successfully",
      batch
    });
  } catch (error) {
    console.error("Error updating batch:", error);
    next(error);
  }
};
