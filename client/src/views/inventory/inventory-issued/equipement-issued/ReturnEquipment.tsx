import React, { useEffect, useState } from 'react';
import { Button, Modal, Label, TextInput } from 'flowbite-react';
import { useDispatch } from 'react-redux';
import { toast } from 'react-toastify';
import { AppDispatch } from 'src/store';

import {
  getIssuedEquipment,
  getStoreEquipment,
  returnEquipment,
} from 'src/features/Inventorymodule/InventoryIssued/IssueEquipmentSlice';

interface IssuedEditProps {
  openModal: boolean;
  data: any; // selected row
  setOpenModal: (val: boolean) => void;
  StoreData: any;
  logindata: any;
}

const ReturnEquipment: React.FC<IssuedEditProps> = ({
  openModal,
  data,
  setOpenModal,
}) => {
  const dispatch = useDispatch<AppDispatch>();

  const [formData, setFormData] = useState<any>({
    id: '',
    quantity: 0,
    return_equipment: '0',
    returned_by: '',
  });

  /* =======================
     PREFILL DATA
  ======================= */
  useEffect(() => {
    if (data) {
      setFormData({
        id: data.id,
        quantity: Number(data.quantity),
        return_equipment: String(data.return_equipment ?? 0),
        returned_by: data.returned_by || '',
      });

    }
  }, [data]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const returnQuantity = Number(formData.return_equipment);
    if (!Number.isFinite(returnQuantity) || returnQuantity < 0) {
      return toast.error('Enter a valid returned quantity');
    }

    if (returnQuantity > formData.quantity) {
      return toast.error(`Returned quantity cannot exceed ${formData.quantity}`);
    }

    try {
      await dispatch(returnEquipment({ ...formData, return_equipment: returnQuantity })).unwrap();

      toast.success('equipment returned successfully');
      dispatch(getIssuedEquipment());
      dispatch(getStoreEquipment());

      setOpenModal(false);
    } catch (err: any) {
      toast.error(err?.message || 'Update failed');
    }
  };

  return (
    <Modal show={openModal} onClose={() => setOpenModal(false)}>
      <Modal.Header>Returned Equipment</Modal.Header>

      <Modal.Body>
        <form onSubmit={handleSubmit} className="grid grid-cols-12 gap-5">
          {/* Equipment */}

          {/* Person */}

          <div className="sm:col-span-6 col-span-12">
            <Label value="Returned Quantity" />
            <TextInput
              type="number"
              min={0}
              max={formData.quantity}
              step="any"
              value={formData.return_equipment}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  return_equipment: e.target.value,
                })
              }
            />
          </div>
          <div className="sm:col-span-6 col-span-12">
            <Label value="Returned By" />
            <TextInput
              value={formData.returned_by}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  returned_by: e.target.value,
                })
              }
            />
          </div>

          {/* Actions */}
          <div className="col-span-12 flex justify-end gap-3">
            <Button color="gray" onClick={() => setOpenModal(false)}>
              Cancel
            </Button>
            <Button type="submit" color="primary">
              Update
            </Button>
          </div>
        </form>
      </Modal.Body>
    </Modal>
  );
};

export default ReturnEquipment;
