import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  createColumnHelper,
} from '@tanstack/react-table';

import { Button } from 'flowbite-react';
import TableComponent from 'src/utils/TableComponent';
import { useDispatch, useSelector } from 'react-redux';
import PaginationComponent from 'src/utils/PaginationComponent';
import { useContext, useEffect, useMemo, useState } from 'react';
import { Icon } from '@iconify/react';
import { AppDispatch } from 'src/store';
import { toast } from 'react-toastify';
import { GetAllQcbatch } from 'src/features/Inventorymodule/Qcinventorymodule/QcinventorySlice';
import {
  addFinishingEntry,
  GetFetchProduction,
  updateFinishentry,
} from 'src/features/Inventorymodule/productionmodule/ProdutionSlice';
import FinishingModal from './FinishingModal';
import EditFinishingModal from './EditFinishingModal';
import { triggerGoogleTranslateRescan } from 'src/utils/triggerTranslateRescan';
import { CustomizerContext } from 'src/context/CustomizerContext';
import { getPermissions } from 'src/utils/getPermissions';

export interface PaginationTableType {
  id: number;
  qc_batch_number: string;
  material_type: string;
  work_order_no: string;
  product_name: string;
  size: string;
  rm_code: any;
  quantity: any;
  finishing: any;
  grn_number: any;
  tested_by: any;
  productionExists: any;
  actions: any;
  qa_qc_status: any;
  production_results: any;
  finishing_entries: any;
  unfinishing: any;
  unfinish_quantity: any;
  finish_quantity: any;
  batch_id: any;
}

const columnHelper = createColumnHelper<PaginationTableType>();

function FinishingTable() {
  const [selectedRow, setSelectedRow] = useState<PaginationTableType | null>(null);
  const [addmodal, setaddmodal] = useState(false);
  const [editmodal, setEditModal] = useState(false);
  const [size, setSize] = useState(null);
  const dispatch = useDispatch<AppDispatch>();
  const logindata = useSelector((state: any) => state.authentication?.logindata);

  const ProductionAlldata = useSelector((state: any) => state.productionData.productiondata);

  const [data, setData] = useState<PaginationTableType[]>([]);

  const [searchText, setSearchText] = useState('');

  const { selectedIconId } = useContext(CustomizerContext) || {};

  const permissions = useMemo(() => {
    return getPermissions(logindata, selectedIconId, 6);
  }, [logindata, selectedIconId]);

  useEffect(() => {
    if (Array.isArray(ProductionAlldata?.data)) {
      setData(ProductionAlldata.data);
    } else {
      setData([]);
    }
  }, [ProductionAlldata]);

  useEffect(() => {
    const fetchStoreData = async () => {
      try {
        const result = await dispatch(GetFetchProduction());
        if (GetFetchProduction.rejected.match(result))
          return console.error('Store Module Error:', result.payload || result.error.message);
      } catch (error) {
        console.error('Unexpected error:', error);
      }
    };
    fetchStoreData();
  }, [dispatch]);

  const handlesubmit = async (data) => {
    try {
      await dispatch(addFinishingEntry(data)).unwrap(); // unwrap for direct success/error
      toast.success('Finishing entry added successfully!');
      dispatch(GetFetchProduction());
      dispatch(GetAllQcbatch());

      setaddmodal(false);
    } catch (error) {
      toast.error(error || 'Something went wrong!');
    }
  };

  const handleupdatedentry = async (data) => {
    try {
      await dispatch(updateFinishentry(data)).unwrap();
      toast.success('Finishing entry updated successfully!');
      dispatch(GetFetchProduction());
      setEditModal(false);
    } catch (error: any) {
      toast.error(error?.message || 'Update failed!');
    }
  };

  const filteredData = useMemo(() => {
    if (!searchText) return data;

    const keyword = searchText.toLowerCase();

    return data?.filter((item) => {
      // ✅ Agar matchedBatch hai tabhi batchNumber lo
      const batchNumber = item.qc_batch_number?.toLowerCase() || '';

      const production = Array.isArray(item?.production_results)
        ? item.production_results[0]
        : null;
      let rmCodes: string[] = [];
      try {
        const parsedRmCodes = JSON.parse(production?.rm_code || '[]');
        rmCodes = (Array.isArray(parsedRmCodes) ? parsedRmCodes : [parsedRmCodes])
          .filter((code) => code !== null && code !== undefined)
          .map((code) => String(code).toLowerCase());
      } catch {}

      const quantities =
        typeof production?.quantity === 'string'
          ? production.quantity.split(',').map((q) => q.trim().toLowerCase())
          : [];

      const entries = Array.isArray(item?.production_results?.[0]?.finishing_entries)
        ? item.production_results[0].finishing_entries
        : Array.isArray(item?.finishing_entries)
          ? item.finishing_entries
          : [];
      const finishQty = entries
        .reduce(
          (total, entry) =>
            total + Number(entry?.total_finishing_qty || entry?.finish_quantity || 0),
          0,
        )
        .toString();
      const unfinishQty = entries
        .reduce(
          (total, entry) =>
            total + Number(entry?.total_unfinishing_qty || entry?.unfinish_quantity || 0),
          0,
        )
        .toString();

      // ✅ Agar matchedBatch nahi mila, tab bhi baaki fields pe search kaam karega
      return (
        batchNumber.includes(keyword) ||
        rmCodes.some((code) => code.includes(keyword)) ||
        quantities.some((qty) => qty.includes(keyword)) ||
        finishQty.includes(keyword) ||
        unfinishQty.includes(keyword)
      );
    });
  }, [data, searchText]);

  const columns = [
    columnHelper.accessor('id', {
      header: 'S. No.',
      cell: (info) => (
        <div className="truncate max-w-56">
          <h6 className="text-base">#{info.row.index + 1}</h6>
        </div>
      ),
    }),
    columnHelper.accessor('qc_batch_number', {
      cell: (info) => {
        const rowData = info.row.original;

        return <p>{rowData?.qc_batch_number || 'No Code'}</p>;
      },
      header: () => <span>Batch Number</span>,
    }),

    columnHelper.accessor('material_type', {
      header: 'Material Type',
      cell: (info) => {
        const value = info.getValue();
        const normalizedValue = value?.toLowerCase();

        return (
          <span
            className={
              normalizedValue === 'export'
                ? 'rounded-full bg-green-100 px-2 py-1 text-xs font-semibold text-green-800'
                : normalizedValue === 'domestic'
                  ? 'rounded-full bg-yellow-100 px-2 py-1 text-xs font-semibold text-yellow-800'
                  : 'text-gray-500'
            }
          >
            {value || '-'}
          </span>
        );
      },
    }),

    columnHelper.accessor('work_order_no', {
      header: 'Work Order No.',
      cell: (info) => <span>{info.getValue() || '-'}</span>,
    }),

    columnHelper.accessor('product_name', {
      cell: (info) => {
        const rowData = info.row.original;
        return <p>{rowData?.product_name || 'No Code'}</p>;
      },
      header: () => <span>Product Name</span>,
    }),

    columnHelper.accessor('rm_code', {
      cell: (info) => {
        const rowIndata = info.row.original;
        let values = [];

        try {
          const raw = rowIndata?.production_results;
          values = Array.isArray(raw) ? raw : JSON.parse(raw || '[]');
        } catch (err) {
          console.error('Failed to parse production_results:', err);
        }

        return values.length ? (
          <div className="flex flex-col gap-1">
            {values.map((v, i) => (
              <div key={i} className="flex items-center gap-2  px-2 py-1 rounded">
                {/* RM CODE */}
                <span className="bg-pink-100 text-pink-800 text-xs px-2 py-0.5 rounded">
                  {v?.rmcodes?.rm_code || 'N/A'}
                </span>

                {/* QUANTITY */}
                <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded">
                  {v?.rm_quantity} {v?.rm_unit || ''}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <span className="text-xs text-gray-400">No RM Code</span>
        );
      },
      header: () => <span>RM Code / Quantity</span>,
    }),

    columnHelper.accessor('finish_quantity', {
      cell: (info) => {
        // Finishing entries belong to the batch and are repeated on every
        // production result. Use the same first entry that EditFinishingModal
        // loads, and sum its rows once to avoid multiplying by RM/PM rows.
        const finishingEntry = info?.row?.original?.production_results?.[0]?.finishing_entries?.[0];
        const finishQties = Array.isArray(finishingEntry?.FinishQties)
          ? finishingEntry.FinishQties
          : [];
        const totalFinishQty = finishQties.length
          ? finishQties.reduce((total, item) => total + (Number(item?.finishing_qty) || 0), 0)
          : Number(finishingEntry?.total_finishing_qty || finishingEntry?.finish_quantity || 0);

        return (
          <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded">
            {totalFinishQty || '-'}
          </span>
        );
      },
      header: () => <span>Finish Quantity</span>,
    }),

    columnHelper.accessor('unfinish_quantity', {
      cell: (info) => {
        const rowData = info?.row?.original;
        const data = rowData?.production_results?.[0];
        const entry = Array.isArray(data?.finishing_entries) ? data.finishing_entries[0] : null;
        return (
          <span className="bg-blue-100 text-blue-800 text-xs px-2 py-0.5 rounded">
            {entry?.total_unfinishing_qty ?? '-'}
          </span>
        );
      },
      header: () => <span>Unfinish Quantity</span>,
    }),

    columnHelper.accessor('actions', {
      cell: (info) => {
        const rowData = info?.row?.original;
        const data = rowData?.production_results?.[0];
        const size = rowData?.size;
        const entry = Array.isArray(data?.finishing_entries) ? data.finishing_entries[0] : null;
        return (
          <div className="flex gap-2">
            {entry ? (
              permissions?.add && (
                <Button
                  color="secondary"
                  onClick={() => {
                    setEditModal(true);
                    triggerGoogleTranslateRescan();
                    setSelectedRow(data);
                    setSize(size);
                  }}
                  outline
                  size="xs"
                  className="border border-primary text-primary hover:bg-primary hover:text-white rounded-md"
                >
                  <Icon icon="material-symbols:edit-outline" height={18} />
                </Button>
              )
            ) : permissions?.add ? (
              <Button
                onClick={() => {
                  setaddmodal(true);
                  triggerGoogleTranslateRescan();
                  setSelectedRow(data);
                  setSize(size);
                }}
                color="secondary"
                outline
                size="xs"
                className="border border-primary text-primary hover:bg-primary hover:text-white rounded-md"
              >
                <Icon icon="material-symbols:add-rounded" height={18} />
              </Button>
            ) : null}
          </div>
        );
      },
      header: () => <span>Actions</span>,
    }),
  ];

  const table = useReactTable({
    data: filteredData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  return (
    <>
      {permissions?.view ? (
        <>
          <div className="p-4">
            <div className="flex justify-end">
              <input
                type="text"
                placeholder="Search..."
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="me-2 p-2 border rounded-md border-gray-300"
              />
            </div>
          </div>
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
            Please contact your administrator if you believe this is an error.
          </p>
        </div>
      )}
      {addmodal && (
        <FinishingModal
          openModal={addmodal}
          setOpenModal={setaddmodal}
          selectedRow={selectedRow}
          size={size}
          handlesubmit={handlesubmit}
        />
      )}
      {editmodal && (
        <EditFinishingModal
          openModal={editmodal}
          setOpenModal={setEditModal}
          selectedRow={selectedRow}
          size={size}
          handleupdatedentry={handleupdatedentry}
          permissions={permissions}
        />
      )}
    </>
  );
}

export default FinishingTable;
