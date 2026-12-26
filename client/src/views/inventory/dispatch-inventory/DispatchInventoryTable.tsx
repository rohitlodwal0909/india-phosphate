import { useContext, useEffect, useMemo, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  createColumnHelper,
} from '@tanstack/react-table';
import { Button, Tooltip } from 'flowbite-react';
import { Icon } from '@iconify/react';
import { useDispatch, useSelector } from 'react-redux';
import { toast } from 'react-toastify';
import TableComponent from 'src/utils/TableComponent';
import PaginationComponent from 'src/utils/PaginationComponent';
import ComonDeletemodal from 'src/utils/deletemodal/ComonDeletemodal';
import VehicleDispatchModal from './VehicleDispatchModal';
import VehicleDispatchEditModal from './VehicleDispatchEditModal';
import ViewDispatchModal from './ViewDispatchModal';
import Portal from 'src/utils/Portal';
import { triggerGoogleTranslateRescan } from 'src/utils/triggerTranslateRescan';
import { AppDispatch, RootState } from 'src/store';
import {
  deleteDispatch,
  GetFetchDispatch,
  updateDispatch,
} from 'src/features/Inventorymodule/dispatchmodule/DispatchSlice';
import { CustomizerContext } from 'src/context/CustomizerContext';
import { getPermissions } from 'src/utils/getPermissions';
import { getDispatchBatches } from 'src/features/Inventorymodule/InventoryIssued/FMIssuedSlice';

interface DispatchDataType {
  id: number;
  po_id?: number;
  poentry?: { id: number; po_no: string };
  work_order_no?: string;
  batches?: Array<{ quantity?: number | string }>;
  Transport?: { transporter_name?: string };
  vehicle_number: string;
  driver_details: string;
  product_name: string;
  booking_date: string;
  delivery_location: string;
  delivered_by: string;
  invoice_number: string;
  remarks: string;
  created_at?: string;
}

const columnHelper = createColumnHelper<DispatchDataType>();

const DispatchInventoryTable = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { logindata } = useSelector((state: RootState) => state.authentication) as any;

  const vehicledata = useSelector((state: RootState) => state.dispatchData.dispatchdata) as any;
  const { dispatchbatch } = useSelector((state: RootState) => state.issuedFM) as any;

  const [data, setData] = useState<DispatchDataType[]>([]);
  const [filteredProductionData, setFilteredProductionData] = useState<any[]>([]);
  const [searchText, setSearchText] = useState('');
  const [modals, setModals] = useState({ add: false, edit: false, view: false, delete: false });
  const [selectedRow, setSelectedRow] = useState<DispatchDataType | null>(null);

  const { selectedIconId } = useContext(CustomizerContext) || {};
  const permissions = useMemo(() => {
    return getPermissions(logindata, selectedIconId, 9);
  }, [logindata, selectedIconId]);

  useEffect(() => {
    setData(Array.isArray(vehicledata?.data) ? vehicledata.data : []);
  }, [vehicledata?.data]);

  useEffect(() => {
    if (!Array.isArray(dispatchbatch) || !Array.isArray(dispatchbatch)) {
      setFilteredProductionData([]);
      return;
    }
    setFilteredProductionData(dispatchbatch || []);
  }, [dispatchbatch]);

  useEffect(() => {
    dispatch(getDispatchBatches());
    dispatch(GetFetchDispatch());
  }, [dispatch]);

  const handleModal = (type: keyof typeof modals, value: boolean, row?: DispatchDataType) => {
    setSelectedRow(row || null);
    setModals((prev) => ({ ...prev, [type]: value }));
    setTimeout(triggerGoogleTranslateRescan, 200);
  };

  const handleConfirmDelete = async () => {
    if (!selectedRow?.id) return toast.error('No entry selected.');
    try {
      await dispatch(deleteDispatch(selectedRow.id)).unwrap();
      toast.success('Dispatch entry deleted successfully!');
      setData((prev) => prev.filter((item) => item.id !== selectedRow.id));
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    } finally {
      handleModal('delete', false);
    }
  };

  const handleUpdate = async (rowdata: DispatchDataType) => {
    try {
      await dispatch(updateDispatch(rowdata)).unwrap();
      toast.success('Dispatch entry updated successfully.');
      dispatch(GetFetchDispatch());
    } catch (err: any) {
      toast.error(err.message || 'Failed to update entry');
    } finally {
      handleModal('edit', false);
    }
  };

  const filteredData = useMemo(() => {
    const normalizedSearch = searchText.trim().toLocaleLowerCase();
    const newestFirst = [...data].sort((left, right) => {
      const leftDate = Date.parse(left.created_at || '');
      const rightDate = Date.parse(right.created_at || '');

      if (Number.isFinite(leftDate) && Number.isFinite(rightDate) && leftDate !== rightDate) {
        return rightDate - leftDate;
      }

      return Number(right.id) - Number(left.id);
    });

    if (!normalizedSearch) return newestFirst;

    return newestFirst.filter((item) => {
      const searchableValues = [
        item.poentry?.po_no,
        item.work_order_no,
        item.product_name,
        item.Transport?.transporter_name,
        item.vehicle_number,
      ];

      return searchableValues.some((value) =>
        String(value ?? '').toLocaleLowerCase().includes(normalizedSearch),
      );
    });
  }, [data, searchText]);

  const columns = useMemo(
    () => [
      columnHelper.accessor('id', {
        header: 'S. No.',
        cell: (info) => (
          <div className="truncate max-w-56">
            <h6 className="text-base">#{info.row.index + 1}</h6>
          </div>
        ),
      }),
      columnHelper.accessor((row) => row.poentry?.po_no || '', {
        id: 'po_no',
        header: 'PO No.',
      }),
      columnHelper.accessor('work_order_no', { header: 'Work Order No.' }),
      columnHelper.accessor('product_name', { header: 'Product Name' }),
      columnHelper.accessor(
        (row) => (row.batches || []).reduce((total, batch) => total + Number(batch.quantity || 0), 0),
        { id: 'quantity', header: 'Quantity' },
      ),
      columnHelper.accessor((row) => row.Transport?.transporter_name || '', {
        id: 'transporter',
        header: 'Transporter',
      }),
      columnHelper.accessor('remarks', { header: 'Remarks' }),
      columnHelper.accessor('vehicle_number', { header: 'Vehicle Number' }),
      columnHelper.accessor('booking_date', { header: 'Booking Date' }),
      columnHelper.accessor('driver_details', { header: 'Driver' }),

      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: (info) => {
          const row = info.row.original;
          return (
            <div className="flex gap-2 notranslate" translate="no">
              {permissions.view && (
                <Tooltip content="View">
                  <Button
                    onClick={() => handleModal('view', true, row)}
                    color="primary"
                    outline
                    size="xs"
                    className="text-primary bg-lightprimary hover:text-white"
                  >
                    <Icon icon="solar:eye-outline" height={18} />
                  </Button>
                </Tooltip>
              )}
              {permissions.edit && (
                <Tooltip content="Edit">
                  <Button
                    size="sm"
                    className="p-0 bg-lightsuccess text-success hover:bg-success hover:text-white"
                    onClick={() => handleModal('edit', true, row)}
                  >
                    <Icon icon="solar:pen-outline" height={18} />
                  </Button>
                </Tooltip>
              )}
              {permissions.del && (
                <Tooltip content="Delete">
                  <Button
                    size="sm"
                    color="lighterror"
                    className="p-0"
                    onClick={() => handleModal('delete', true, row)}
                  >
                    <Icon icon="solar:trash-bin-minimalistic-outline" height={18} />
                  </Button>
                </Tooltip>
              )}
            </div>
          );
        },
      }),
    ],
    [permissions, filteredProductionData],
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  });

  return (
    <div className="p-1">
      <div className="flex justify-end mb-2">
        {permissions.view && (
          <input
            type="text"
            placeholder="Search PO / Work Order / Product / Transporter / Vehicle"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="me-2 p-2 border rounded-md border-gray-300"
          />
        )}
        {permissions.add && (
          <Button
            onClick={() => handleModal('add', true)}
            color="primary"
            outline
            size="sm"
            className="border border-primary bg-primary text-white rounded-md"
          >
            Add Dispatch Entry
          </Button>
        )}
      </div>
      {permissions.view ? (
        <>
          <div className="w-full overflow-x-auto">
            <TableComponent table={table} flexRender={flexRender} columns={columns} />
          </div>
          <PaginationComponent table={table} />
        </>
      ) : (
        <div className="flex flex-col items-center justify-center my-20 space-y-4">
          <Icon
            icon="fluent:person-prohibited-20-filled"
            className="text-red-500"
            width="60"
            height="60"
          />
          <div className="text-red-600 text-xl font-bold text-center px-4">
            You do not have permission to view this table.
          </div>
          <p className="text-sm text-gray-500 text-center px-6">
            Please contact your administrator.
          </p>
        </div>
      )}

      {modals.delete && (
        <Portal>
          <ComonDeletemodal
            isOpen={modals.delete}
            setIsOpen={() => handleModal('delete', false)}
            selectedUser={selectedRow}
            title="Are you sure you want to Delete this Dispatch Entry ?"
            handleConfirmDelete={handleConfirmDelete}
          />
        </Portal>
      )}
      {modals.view && (
        <Portal>
          <ViewDispatchModal
            placeModal={modals.view}
            setPlaceModal={() => handleModal('view', false)}
            selectedRow={selectedRow}
            modalPlacement="center"
          />
        </Portal>
      )}
      {modals.add && (
        <Portal>
          <VehicleDispatchModal
            openModal={modals.add}
            setOpenModal={() => handleModal('add', false)}
            StoreData={filteredProductionData}
          />
        </Portal>
      )}
      {modals.edit && (
        <Portal>
          <VehicleDispatchEditModal
            openModal={modals.edit}
            setOpenModal={() => handleModal('edit', false)}
            selectedRow={selectedRow}
            StoreDatas={filteredProductionData}
            handleupdated={handleUpdate}
          />
        </Portal>
      )}
    </div>
  );
};

export default DispatchInventoryTable;
