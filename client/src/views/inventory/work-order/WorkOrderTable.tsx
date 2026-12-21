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
import TableComponent from 'src/utils/TableComponent';
import PaginationComponent from 'src/utils/PaginationComponent';
import Portal from 'src/utils/Portal';
import { triggerGoogleTranslateRescan } from 'src/utils/triggerTranslateRescan';
import { AppDispatch, RootState } from 'src/store';
import { CustomizerContext } from 'src/context/CustomizerContext';
import { getPermissions } from 'src/utils/getPermissions';
import ViewWorkOrderModal from './ViewWorkOrderModal';
import {
  getPurchaseOrders,
  updateWorkOrderStatus,
} from 'src/features/marketing/PurchaseOrderSlice';
import AddWorkOrder from './AddWorkOrder';
import Remark from './Remark';
import { toast } from 'react-toastify';
import { Badge } from 'flowbite-react';
import PasswordVerifyModal from './PasswordVerifyModal';
import { GetProduct } from 'src/features/master/Product/ProductSlice';
import DepartmentRemerk from './DepartmentRemerk';
import POTrackerModal from './POTrackerModal';

interface PurchaseOrderDataType {
  id: number;
  user_id: number;
  po_no: string;
  company_name?: string;
  customer_name?: string;
  work_order_no?: string;
  grade?: string;
  quantity?: string | number;
  workNo?: {
    id: number;
    work_order_no: string;
    remark: string;
    status: string;
    department: string;
    department_remark: string;
  };
  customers?: {
    company_name: string;
  };
  product_name: string;
  priority: string;
}

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case 'High':
      return 'bg-red-500';
    case 'Priority':
      return 'bg-blue-500';
    case 'Normal':
      return 'bg-black';
    default:
      return 'bg-gray-400';
  }
};

const parseProducts = (product: any) => {
  const products = product?.products;
  if (!products) return [];

  try {
    const parsedProducts = typeof products === 'string' ? JSON.parse(products) : products;
    return Array.isArray(parsedProducts) ? parsedProducts : [];
  } catch (err) {
    console.error('Invalid products JSON', err);
    return [];
  }
};

const collectSearchableText = (value: any): string => {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(collectSearchableText).join(' ');
  if (typeof value === 'object') {
    return Object.values(value).map(collectSearchableText).join(' ');
  }
  return String(value);
};

const normalizeSearchText = (value: string): string =>
  value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

const columnHelper = createColumnHelper<PurchaseOrderDataType>();

const ViewWorkOrderTable = () => {
  const dispatch = useDispatch<AppDispatch>();

  const logindata = useSelector((state: RootState) => state.authentication?.logindata) as any;

  const purchaseOrders = useSelector(
    (state: RootState) => state.purchaseOrder.purchaseOrders,
  ) as any;

  const products = useSelector((state: RootState) => state.products.productdata) as any;

  const productMap = useMemo(() => {
    const map: any = {};

    products?.forEach((p: any) => {
      map[p.id] = p.product_name;
    });

    return map;
  }, [products]);

  const remarkPermission = logindata?.admin?.id === 5;

  const [searchText, setSearchText] = useState('');

  const data: PurchaseOrderDataType[] = Array.isArray(purchaseOrders) ? purchaseOrders : [];

  const [modals, setModals] = useState({
    add: false,
    view: false,
    remark: false,
    depart_remark: false,
  });

  const [passwordModal, setPasswordModal] = useState(false);
  const [poTrackerOpen, setPoTrackerOpen] = useState(false);

  const [selectedRow, setSelectedRow] = useState<PurchaseOrderDataType | null>(null);

  const { selectedIconId } = useContext(CustomizerContext) || {};

  const permissions = useMemo(() => {
    return getPermissions(logindata, selectedIconId, 10);
  }, [logindata, selectedIconId]);

  useEffect(() => {
    dispatch(getPurchaseOrders());
    dispatch(GetProduct());
  }, [dispatch]);

  const handleModal = (type: keyof typeof modals, value: boolean, row?: PurchaseOrderDataType) => {
    setSelectedRow(row || null);
    setModals((prev) => ({ ...prev, [type]: value }));
    setTimeout(triggerGoogleTranslateRescan, 200);
  };

  const filteredData = useMemo(() => {
    const search = normalizeSearchText(searchText);
    if (!search) return data;

    return data.filter((item) => {
      const productValues = parseProducts(item).flatMap((product: any) => [
        productMap[product.product_id],
        product.product_name,
        product.name,
        product.grade,
        product.quantity,
        product.quantity != null ? `${product.quantity} KG` : '',
      ]);
      const searchableText = normalizeSearchText(
        [
          collectSearchableText(item),
          item.company_name,
          item.customer_name,
          item.work_order_no,
          item.grade,
          item.quantity,
          ...productValues,
        ]
          .map((value) => String(value ?? ''))
          .join(' '),
      );

      return searchableText.includes(search);
    });
  }, [data, productMap, searchText]);

  const handleApprove = async (row: PurchaseOrderDataType, status: string) => {
    try {
      const payload = {
        id: row.workNo?.id,
        status: status,
      };

      await dispatch(updateWorkOrderStatus(payload)).unwrap();

      toast.success(`Work Order ${status}`);

      dispatch(getPurchaseOrders());
    } catch (err) {
      toast.error('Status update failed');
    }
  };

  const handlePasswordSuccess = () => {
    handleModal('view', true, selectedRow || undefined);
  };

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: 'serial',
        header: 'S. No.',
        cell: (info) => <span>#{info.row.index + 1}</span>,
      }),

      columnHelper.display({
        id: 'company_name',
        header: 'Company Name',
        cell: (info) => {
          return (
            <span>
              <p className="max-w-[300px] whitespace-normal break-words text-sm">
                {info.row.original.customers?.company_name}
              </p>
            </span>
          );
        },
      }),

      columnHelper.display({
        id: 'po_no',
        header: 'PO No.',
        cell: (info) => {
          return (
            <span>
              <p className="max-w-[350px] whitespace-normal break-words text-sm">
                {info.row.original.po_no}
              </p>
            </span>
          );
        },
      }),

      columnHelper.display({
        id: 'workNo',
        header: 'Work Order No.',
        cell: (info) => {
          return <span>{info.row.original.workNo?.work_order_no}</span>;
        },
      }),

      columnHelper.display({
        id: 'product_name',
        header: 'Product Name',
        cell: (info) => {
          const rowProducts = parseProducts(info.row.original);

          if (!rowProducts?.length) return '-';

          const names = rowProducts.map((p: any) => productMap[p.product_id] || '-');

          return (
            <span>
              <p className="max-w-[350px] whitespace-normal break-words text-sm">
                {names.join(', ')}
              </p>
            </span>
          );
        },
      }),

      columnHelper.display({
        id: 'grade',
        header: 'Grade',
        cell: (info) => {
          const products = parseProducts(info.row.original);

          if (!products.length) return '-';

          return <span>{products.map((p: any) => p.grade).join(', ')}</span>;
        },
      }),

      columnHelper.display({
        id: 'quantity',
        header: 'Quantity',
        cell: (info) => {
          const products = parseProducts(info.row.original);

          if (!products.length) return '-';

          return (
            <span>
              <p className="max-w-[350px] whitespace-normal break-words text-sm">
                {products.map((p: any) => `${p.quantity} KG`).join(', ')}
              </p>
            </span>
          );
        },
      }),

      columnHelper.accessor('priority', {
        header: 'Priority',
        cell: (info) => (
          <div className="truncate">
            <div className="flex items-center gap-2 mt-1">
              <span
                className={`w-3 h-3 rounded-full ${getPriorityColor(info.row.original.priority)}`}
              />
              <p className="text-gray-900 font-medium">{info.row.original.priority || '-'}</p>
            </div>
          </div>
        ),
      }),

      columnHelper.accessor('workNo', {
        header: 'Department',
        cell: (info) => (
          <p className="text-gray-900 font-medium">{info.row.original.workNo?.department || '-'}</p>
        ),
      }),

      columnHelper.accessor('workNo', {
        header: 'Deparment remark',
        cell: (info) => (
          <p className="text-gray-900 font-medium">
            {info.row.original.workNo?.department_remark || '-'}
          </p>
        ),
      }),

      columnHelper.display({
        id: 'status',
        header: 'Status',
        cell: (info) => {
          const status = info.row.original.workNo?.status;

          if (!status) return '-';

          const colors: Record<string, string> = {
            NEW: 'secondary',
            PENDING: 'warning',
            APPROVED: 'success',
            REJECTED: 'failure',
            HOLD: 'secondary',
          };

          return (
            <Badge color={colors[status.toUpperCase()] || 'secondary'} className="capitalize">
              {status}
            </Badge>
          );
        },
      }),

      columnHelper.display({
        id: 'actions',
        header: 'Actions',
        cell: (info) => {
          const row = info.row.original;

          return (
            <div className="flex gap-2 notranslate" translate="no">
              {remarkPermission && (
                <>
                  <Tooltip content="Approve">
                    <Button
                      size="xs"
                      color="success"
                      onClick={() => handleApprove(row, 'Approved')}
                    >
                      <Icon icon="mdi:check-circle-outline" height={18} />
                    </Button>
                  </Tooltip>

                  <Tooltip content="Not Approve">
                    <Button size="xs" color="error" onClick={() => handleApprove(row, 'Rejected')}>
                      <Icon icon="mdi:close-circle-outline" height={18} />
                    </Button>
                  </Tooltip>
                </>
              )}
              {permissions.view && (
                <Tooltip content="View">
                  <Button
                    size="xs"
                    color="primary"
                    outline
                    onClick={() => {
                      setSelectedRow(row);
                      setPasswordModal(true);
                    }}
                  >
                    <Icon icon="solar:eye-outline" height={18} />
                  </Button>
                </Tooltip>
              )}

              <Tooltip content="PO Tracker">
                <Button
                  size="xs"
                  color="light"
                  onClick={() => {
                    setSelectedRow(row);
                    setPoTrackerOpen(true);
                  }}
                >
                  <Icon icon="solar:route-outline" height={18} />
                </Button>
              </Tooltip>

              {/* {permissions.add && (
                <Tooltip content="Add Work Order">
                  <Button size="xs" color="success" onClick={() => handleModal('add', true, row)}>
                    <Icon icon="material-symbols:add-rounded" height={18} />
                  </Button>
                </Tooltip>
              )} */}

              <Tooltip content="Add Remark">
                <Button
                  size="xs"
                  color="success"
                  onClick={() => handleModal('depart_remark', true, row)}
                >
                  <Icon icon="mdi:comment-plus-outline" height={18} />
                </Button>
              </Tooltip>

              {remarkPermission && (
                <Tooltip content="Add Remark">
                  <Button
                    size="xs"
                    color="warning"
                    onClick={() => handleModal('remark', true, row)}
                  >
                    <Icon icon="mdi:comment-plus-outline" height={18} />
                  </Button>
                </Tooltip>
              )}
            </div>
          );
        },
      }),
    ],
    [permissions, remarkPermission, productMap],
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 10 },
    },
  });

  return (
    <div className="p-1">
      <div className="w-full min-w-0 max-w-full p-1">
        <div className="flex justify-end mb-2">
          {permissions.view && (
            <input
              type="text"
              placeholder="Search..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="p-2 border rounded-md border-gray-300"
            />
          )}
        </div>

        {permissions.view ? (
          <>
            <div className="w-full overflow-x-auto rounded-lg border border-gray-200">
              <div className="min-w-[1800px]">
                <TableComponent table={table} flexRender={flexRender} columns={columns} />
              </div>
            </div>

            <PaginationComponent table={table} />
          </>
        ) : (
          <div className="flex flex-col items-center justify-center my-20 space-y-4">
            <Icon icon="fluent:person-prohibited-20-filled" className="text-red-500" width="60" />
            <div className="text-red-600 text-xl font-bold text-center">
              You do not have permission to view this table.
            </div>
          </div>
        )}

        {modals.view && (
          <Portal>
            <ViewWorkOrderModal
              placeModal={modals.view}
              setPlaceModal={() => handleModal('view', false)}
              selectedRow={selectedRow}
              modalPlacement="center"
            />
          </Portal>
        )}

        {modals.add && (
          <Portal>
            <AddWorkOrder
              placeModal={modals.add}
              setPlaceModal={() => handleModal('add', false)}
              selectedRow={selectedRow}
            />
          </Portal>
        )}

        {modals.remark && (
          <Portal>
            <Remark
              placeModal={modals.remark}
              setPlaceModal={() => handleModal('remark', false)}
              selectedRow={selectedRow}
            />
          </Portal>
        )}

        {modals.depart_remark && (
          <Portal>
            <DepartmentRemerk
              placeModal={modals.depart_remark}
              setPlaceModal={() => handleModal('depart_remark', false)}
              selectedRow={selectedRow}
            />
          </Portal>
        )}

        <PasswordVerifyModal
          open={passwordModal}
          logindata={logindata}
          setOpen={setPasswordModal}
          onSuccess={handlePasswordSuccess}
        />
        <POTrackerModal
          open={poTrackerOpen}
          poId={selectedRow?.id}
          onClose={() => setPoTrackerOpen(false)}
        />
      </div>
    </div>
  );
};

export default ViewWorkOrderTable;
