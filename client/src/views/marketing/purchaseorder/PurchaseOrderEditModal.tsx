import React, { useEffect, useState } from 'react';
import { Button, Modal, Label, TextInput, Textarea, Checkbox } from 'flowbite-react';
import Select from 'react-select';
import { toast } from 'react-toastify';
import { getAllCustomers, updatePurchaseOrder } from 'src/features/marketing/PurchaseOrderSlice';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from 'src/store';
import { GetProduct } from 'src/features/master/Product/ProductSlice';
import { GetPmCode } from 'src/features/master/PmCode/PmCodeSlice';
import { GetGrade } from 'src/features/master/Grade/GradeSlice';
import { allUnits } from 'src/utils/AllUnit';
import {
  calculatePurchaseOrderLineTotal,
  getPurchaseOrderCurrencyLabel,
  normalizePurchaseOrderCurrency,
  purchaseOrderCurrencyOptions,
} from 'src/utils/purchaseOrderCurrency';

interface PurchaseOrderEditModalProps {
  openModal: boolean;
  setOpenModal: (val: boolean) => void;
  selectedRow: any;
  onUpdated: () => void;
}

const gstOptions = [
  { value: 18, label: '18%' },
  { value: 0.1, label: '0.1%' },
  { value: 0, label: 'Nil' },
];

const PurchaseOrderEditModal: React.FC<PurchaseOrderEditModalProps> = ({
  openModal,
  setOpenModal,
  selectedRow,
  onUpdated,
}) => {
  const [formData, setFormData] = useState<any>({});
  const [submitting, setSubmitting] = useState(false);
  const dispatch = useDispatch<any>();

  // ✅ Set selected row data
  useEffect(() => {
    if (!selectedRow) return;

    setFormData({
      ...selectedRow,
      expected_delivery_date: selectedRow.expected_delivery_date
        ? selectedRow.expected_delivery_date.split('T')[0]
        : '',
      export: selectedRow.export == '1',
      domestic: selectedRow.domestic == '1',
    });

    // Products parse
    if (selectedRow.products) {
      try {
        const parsed =
          typeof selectedRow.products === 'string'
            ? JSON.parse(selectedRow.products)
            : selectedRow.products;

        const formatted = parsed.map((p: any) => ({
          product_id: p.product_id ?? p.product_name ?? '',
          product_name: p.product_name ?? p.product_id ?? '',
          grade: p.grade || '',
          quantity: p.quantity || '',
          quantity_date: p.quantity_date || '',
          quantity_dates:
            Array.isArray(p.quantity_dates) && p.quantity_dates.length
              ? p.quantity_dates.map((entry: any) => ({
                  ...entry,
                  unit: entry.unit || p.unit || '',
                }))
              : [{ quantity: p.quantity || '', date: p.quantity_date || '', unit: p.unit || '' }],
          unit: p.unit || '',
          rate: p.rate || '',
          currency: normalizePurchaseOrderCurrency(p.currency),
          gst: p.gst || '',
          total: calculatePurchaseOrderLineTotal(p),
          packing: p.packing || '',
          pro_freight: p.pro_freight || '',
          existing_file: p.file || p.existing_file || null,
          file: null,
        }));

        setProducts(formatted);
      } catch {
        setProducts([]);
      }
    }
  }, [selectedRow]);

  const customers = useSelector((state: RootState) => state.purchaseOrder.customers) as any;
  const { productdata } = useSelector((state: any) => state.products);

  const { pmcodedata } = useSelector((state: any) => state.pmcodes);

  const grades = useSelector((state: RootState) => state.grades.gradedata) ?? [];

  const packingOptions = pmcodedata?.map((p: any) => ({
    label: p.name, // ya jo bhi field ho
    value: p.name,
  }));

  const productOptions = productdata?.map((p: any) => ({
    label: `${p.product_name} (${p.grade || ''})`,
    value: p.id,
    grade: p.grade,
    rate: p.rate,
  }));

  const customerOptions = customers?.map((c: any) => {
    // let address = '';

    // if (c.addresses) {
    //   try {
    //     const parsed = typeof c.addresses === 'string' ? JSON.parse(c.addresses) : c.addresses;

    //     if (Array.isArray(parsed) && parsed.length > 0) {
    //       const addr = parsed[0];
    //       address = `${addr.company_address || ''}, ${addr.factory_address || ''}, ${addr.city || ''}, ${addr.country || ''}`;
    //     }
    //   } catch (err) {
    //     address = '';
    //   }
    // }

    return {
      label: c.company_name,
      value: c.id,
      address: c.company_address,
    };
  });

  const [products, setProducts] = useState([
    {
      product_name: '',
      grade: '',
      quantity: '',
      quantity_date: '',
      quantity_dates: [{ quantity: '', date: '' }],
      unit: '',
      rate: '',
      currency: '',
      gst: '',
      pro_freight: '',
      total: '',
      packing: '',
      file: null,
    },
  ]);

  const handleProductChange = (index: number, field: string, value: any) => {
    const updated = products.map((product, productIndex) => {
      if (productIndex !== index) return product;
      const nextProduct = {
        ...product,
        [field]: value,
        ...(field === 'product_name' ? { product_id: value } : {}),
      };
      return { ...nextProduct, total: calculatePurchaseOrderLineTotal(nextProduct) };
    });
    setProducts(updated);
  };

  const handleQuantityDatesChange = (index: number, quantity_dates: any[]) => {
    const updated = [...products];
    const product = { ...updated[index], quantity_dates };
    product.quantity = String(
      quantity_dates.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    );
    product.unit = quantity_dates[0]?.unit || '';
    product.total = calculatePurchaseOrderLineTotal(product);
    updated[index] = product;
    setProducts(updated);
  };

  const addRow = () => {
    setProducts([
      ...products,
      {
        product_name: '',
        grade: '',
        quantity: '',
        quantity_date: '',
        quantity_dates: [{ quantity: '', date: '' }],
        unit: '',
        currency: '',
        pro_freight: '',
        rate: '',
        gst: '',
        total: '',
        packing: '',
        file: null,
      },
    ]);
  };

  const removeRow = (index: number) => {
    const updated = products.filter((_, i) => i !== index);
    setProducts(updated);
  };

  const handleCustomerChange = (selected: any) => {
    setFormData({
      ...formData,
      company_id: selected.value,
      company_address: selected.address,
    });
  };

  // ✅ Auto Total Calculation
  useEffect(() => {
    dispatch(getAllCustomers());
    dispatch(GetProduct());
    dispatch(GetPmCode());
    dispatch(GetGrade());
  }, []);

  const handleChange = (e: any) => {
    const { name, value, type, checked } = e.target;
    setFormData({
      ...formData,
      [name]: type === 'checkbox' ? checked : value,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    try {
      setSubmitting(true);
      const payload = new FormData();

      payload.append('po_no', formData.po_no);
      payload.append('company_id', formData.company_id);
      payload.append('company_address', formData.company_address);

      payload.append('po_date', formData.po_date);
      payload.append('destination', formData.destination);
      payload.append('po_remark', formData.po_remark);

      payload.append('customer_name', formData.customer_name);
      payload.append('delivery_address', formData.delivery_address);
      payload.append('freight', formData.freight);
      payload.append('payment_terms', formData.payment_terms);
      payload.append('expected_delivery_date', formData.expected_delivery_date);

      payload.append('company_type', formData.company_type || '');
      payload.append('country_name', formData.country_name || '');
      payload.append('inco_term', formData.inco_term || '');
      payload.append('discharge_port', formData.discharge_port || '');
      payload.append('remark', formData.remark || '');
      payload.append('commission', formData.commission || '');
      payload.append('insurance', formData.insurance || '');
      payload.append('insurance_remark', formData.insurance_remark || '');
      payload.append('customise_labels', formData.customise_labels || '');
      payload.append('priority', formData.priority || '');
      payload.append('type', formData.export ? 'export' : 'domestic');

      payload.append('products', JSON.stringify(products));

      products.forEach((p, index) => {
        if (p.file) {
          payload.append(`file_${index}`, p.file);
        }
      });

      /* ✅ IMPORTANT FIX */
      const res = await dispatch(
        updatePurchaseOrder({
          id: formData.id,
          data: payload,
        }),
      ).unwrap();

      toast.success(res.message || 'Purchase Order Updated Successfully ✅');

      onUpdated();
      setOpenModal(false);
    } catch (error: any) {
      // ✅ Backend error show (PO duplicate etc)
      toast.error((typeof error === 'string' ? error : error?.message) || 'Update failed ❌');

      console.error('Error submitting purchase order:', error);
    } finally {
      setSubmitting(false);
    }
  };

  type PriorityOption = {
    value: string;
    label: string;
    color: string;
  };

  const priorityOptions: PriorityOption[] = [
    {
      value: 'High',
      label: 'High Priority',
      color: '#ef4444',
    },
    {
      value: 'Priority',
      label: 'Priority',
      color: '#2563eb',
    },
    {
      value: 'Normal',
      label: 'Normal',
      color: '#e9ec1a',
    },
  ];

  const formatOptionLabel = (option: PriorityOption) => (
    <div className="flex items-center gap-2">
      <span
        style={{
          backgroundColor: option.color,
          width: 12,
          height: 12,
          borderRadius: '50%',
          display: 'inline-block',
        }}
      />
      {option.label}
    </div>
  );
  return (
    <Modal show={openModal} onClose={() => setOpenModal(false)} size="5xl">
      <Modal.Header>Edit Purchase Order</Modal.Header>
      <Modal.Body>
        <form onSubmit={handleSubmit} className="grid grid-cols-12 gap-5">
          {/* Company Name */}
          <div className="col-span-6">
            <Label value="PO No." />
            <TextInput name="po_no" value={formData.po_no || ''} onChange={handleChange} />
          </div>

          <div className="col-span-6">
            <Label value="Company Type" />
            <select
              name="company_type"
              value={formData.company_type || ''}
              className="w-full border border-gray-500 p-2 rounded-md"
              onChange={handleChange}
            >
              <option value="">Select Company Type</option>
              <option value="Trader">Trader</option>
              <option value="manufacture">Manufacture</option>
            </select>
          </div>

          {/* Company Name */}
          <div className="col-span-6">
            <Label value="Company Name" />
            <Select
              options={customerOptions}
              value={customerOptions.find((c: any) => c.value === formData.company_id)}
              onChange={handleCustomerChange}
            />{' '}
          </div>

          {/* Company Address */}
          <div className="col-span-6">
            <Label value="Company Address" />
            <TextInput
              name="company_address"
              value={formData.company_address || ''}
              onChange={handleChange}
            />
          </div>

          <div className="col-span-6">
            <Label value="PO Date" />
            <TextInput
              type="date"
              name="po_date"
              value={formData.po_date}
              onChange={handleChange}
              placeholder="Enter PO Date"
            />
          </div>

          <div className="col-span-6">
            <Label value="Destination" />
            <TextInput
              name="destination"
              value={formData.destination}
              onChange={handleChange}
              placeholder="Enter Destination"
            />
          </div>

          {formData.company_type == 'Trader' && (
            <div className="col-span-4">
              <Label value="End Customer name" />
              <TextInput
                name="customer_name"
                value={formData.customer_name}
                placeholder="Enter End Customer name"
                onChange={handleChange}
              />
            </div>
          )}

          {/* Delivery Address */}
          <div className="col-span-12">
            <Label value="Delivery Address" />
            <Textarea
              name="delivery_address"
              value={formData.delivery_address || ''}
              onChange={handleChange}
            />
          </div>

          {products.map((product, index) => (
            <React.Fragment key={index}>
              {/* Product Name */}
              <div className="col-span-4">
                <Label value="Product Name" />
                <Select
                  options={productOptions}
                  value={productOptions?.find(
                    (o: any) => String(o.value) === String((product as any).product_id),
                  )}
                  onChange={(selected: any) => {
                    handleProductChange(index, 'product_name', selected.value);
                  }}
                />
              </div>

              {/* Grade */}
              <div className="col-span-2">
                <Label value="Grade" />
                {/* <TextInput
                  placeholder="Grade"
                  value={product.grade}
                  onChange={(e) => handleProductChange(index, 'grade', e.target.value)}
                /> */}

                <select
                  className="w-full border rounded p-2 text-gray"
                  value={product.grade}
                  onChange={(e) => handleProductChange(index, 'grade', e.target.value)}
                >
                  <option value="">Select Grade</option>
                  {Array.isArray(grades) &&
                    grades.map((g: any) => (
                      <option key={g.id} value={g.grade}>
                        {g.grade}
                      </option>
                    ))}
                </select>
              </div>

              {/* Quantity */}
              {/* <div className="col-span-2">
                <Label value="Qty" />
                <TextInput
                  type="number"
                  placeholder="Qty"
                  value={product.quantity}
                  onChange={(e) => handleProductChange(index, 'quantity', e.target.value)}
                />
              </div> */}

              <div className="col-span-5">
                <Label value="Qty / Date" />
                {(product as any).quantity_dates.map((entry: any, entryIndex: number) => (
                  <div
                    key={entryIndex}
                    className="grid grid-cols-[1.6fr_100px_1fr_auto] gap-2 mb-2 items-center"
                  >
                    <input
                      type="number"
                      min={0}
                      step="any"
                      placeholder="Quantity"
                      className="min-w-0 rounded-md border border-gray-300 px-3 py-2 text-sm"
                      value={entry.quantity}
                      onChange={(e) => {
                        const quantity_dates = [...(product as any).quantity_dates];
                        quantity_dates[entryIndex] = { ...entry, quantity: e.target.value };
                        handleQuantityDatesChange(index, quantity_dates);
                      }}
                    />
                    <select
                      aria-label={`Unit for quantity ${entryIndex + 1}`}
                      value={entry.unit || ''}
                      onChange={(e) => {
                        const quantity_dates = [...(product as any).quantity_dates];
                        quantity_dates[entryIndex] = { ...entry, unit: e.target.value };
                        handleQuantityDatesChange(index, quantity_dates);
                      }}
                      className="min-w-0 rounded border border-gray-300 px-2 py-2 text-sm"
                    >
                      <option value="">Unit</option>
                      {allUnits.map((unit) => (
                        <option key={unit.value} value={unit.value}>
                          {unit.value}
                        </option>
                      ))}
                    </select>
                    <TextInput
                      type="date"
                      value={entry.date || ''}
                      onChange={(e) => {
                        const quantity_dates = [...(product as any).quantity_dates];
                        quantity_dates[entryIndex] = { ...entry, date: e.target.value };
                        handleQuantityDatesChange(index, quantity_dates);
                      }}
                    />
                    {entryIndex > 0 && (
                      <Button
                        type="button"
                        color="failure"
                        size="xs"
                        onClick={() => {
                          const quantity_dates = (product as any).quantity_dates.filter(
                            (_: any, i: number) => i !== entryIndex,
                          );
                          handleQuantityDatesChange(index, quantity_dates);
                        }}
                      >
                        ×
                      </Button>
                    )}
                  </div>
                ))}
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="xs"
                    color="light"
                    onClick={() =>
                      handleQuantityDatesChange(index, [
                        ...(product as any).quantity_dates,
                        { quantity: '', date: '' },
                      ])
                    }
                  >
                    + Add Qty / Date
                  </Button>
                </div>
              </div>

              {/* Rate */}
              <div className="col-span-2">
                <Label
                  value={`Rate${product.currency ? ` (${getPurchaseOrderCurrencyLabel(product.currency)})` : ''}`}
                />
                <TextInput
                  type="number"
                  min={0}
                  step="any"
                  placeholder="Rate"
                  value={product.rate}
                  onChange={(e) => handleProductChange(index, 'rate', e.target.value)}
                />
              </div>

              <div className="col-span-2">
                <Label value="Currency" />
                <select
                  className="w-full border border-gray-500 p-2 rounded-md"
                  value={product.currency}
                  onChange={(e) => handleProductChange(index, 'currency', e.target.value)}
                >
                  <option value="">Select Currency</option>
                  {purchaseOrderCurrencyOptions.map((currency) => (
                    <option key={currency.value} value={currency.value}>
                      {currency.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* GST */}
              <div className="col-span-2">
                <Label value="GST" />
                <Select
                  options={gstOptions}
                  value={gstOptions.find((g) => g.value === Number(product.gst))}
                  onChange={(val: any) => handleProductChange(index, 'gst', val.value)}
                />
              </div>
              <div className="col-span-2">
                <Label
                  value={`Freight${product.currency ? ` (${getPurchaseOrderCurrencyLabel(product.currency)})` : ''}`}
                />
                <TextInput
                  type="number"
                  min={0}
                  step="any"
                  value={product.pro_freight}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (Number(value) < 0) return;
                    handleProductChange(index, 'pro_freight', value);
                  }}
                />
              </div>

              {/* Total */}
              <div className="col-span-2">
                <Label value="Total" />
                <TextInput value={product.total ?? ''} readOnly />
              </div>

              {/* Packing */}
              <div className="col-span-3">
                <Label value="Packing" />
                <Select
                  options={packingOptions}
                  value={packingOptions.find((opt: any) => opt.value === product.packing)}
                  onChange={(selected: any) => {
                    handleProductChange(index, 'packing', selected.value);
                  }}
                />
              </div>

              {/* IHS File */}
              {product.grade === 'IHS' && (
                <div className="col-span-3">
                  <Label value="IHS Upload" />
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(e: any) => handleProductChange(index, 'file', e.target.files[0])}
                  />
                </div>
              )}

              {/* Remove Button */}
              <div className="col-span-1 flex items-center">
                {index > 0 && (
                  <Button color="failure" size="xs" onClick={() => removeRow(index)}>
                    Remove
                  </Button>
                )}
              </div>
              <div className="col-span-6"></div>
            </React.Fragment>
          ))}
          <div className="col-span-12">
            <Button color="primary" size="sm" onClick={addRow}>
              + Add Product
            </Button>
          </div>

          {/* Freight */}
          <div className="col-span-6">
            <Label value="Freight" />
            <TextInput name="freight" value={formData.freight || ''} onChange={handleChange} />
          </div>

          {/* Payment Terms */}

          <div className="col-span-6">
            <Label value="Payment Terms" />
            <select
              name="payment_terms"
              className="w-full border border-gray-500 p-2 rounded-md"
              value={formData.payment_terms || ''}
              onChange={handleChange}
            >
              <option value="">Select Payment Term</option>
              <option value="Advance">Advance</option>
              <option value="LC">LC</option>
              <option value="Credit">Credit</option>
              <option value="Immediate">Immediate</option>
            </select>
          </div>

          {['LC', 'Credit'].includes(formData.payment_terms) && (
            <div className="col-span-6">
              <Label value="Remark" />
              <Textarea
                value={formData.remark || ''}
                name="remark"
                placeholder="Enter remark"
                onChange={handleChange}
              />
            </div>
          )}

          {/* Domestic / Export */}
          <div className="col-span-12 flex gap-6 items-center">
            <label className="flex items-center gap-2 cursor-pointer text-yellow-600 font-medium">
              <Checkbox
                name="domestic"
                checked={formData.domestic || false}
                onChange={handleChange}
              />
              <span className="bg-yellow-100 text-yellow-800 px-3 py-1 rounded-md border border-yellow-300">
                Domestic
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-green-600 font-medium">
              <Checkbox name="export" checked={formData.export || false} onChange={handleChange} />
            </label>

            <span className="bg-green-100 text-green-800 px-3 py-1 rounded-md border border-green-300">
              Export
            </span>
          </div>

          {/* Export Fields */}
          {formData.export && (
            <>
              <div className="col-span-4">
                <Label value="Country Name" />
                <TextInput
                  name="country_name"
                  value={formData.country_name || ''}
                  onChange={handleChange}
                />
              </div>

              <div className="col-span-4">
                <Label value="Inco Term" />
                <select
                  name="inco_term"
                  className="w-full border rounded p-2"
                  value={formData.inco_term || ''}
                  onChange={handleChange}
                >
                  <option value="">Select Inco Term</option>
                  <option value="EXW">EXW</option>
                  <option value="FCA">FCA</option>
                  <option value="FAS">FAS</option>
                  <option value="FOB">FOB</option>
                  <option value="CFR">CFR</option>
                  <option value="CIF">CIF</option>
                  <option value="CPT">CPT</option>
                  <option value="CIP">CIP</option>
                  <option value="DPU">DPU</option>
                  <option value="DAP">DAP</option>
                  <option value="DDP">DDP</option>
                </select>
              </div>

              <div className="col-span-4">
                <Label value="Discharge Port" />
                <TextInput
                  name="discharge_port"
                  value={formData.discharge_port || ''}
                  onChange={handleChange}
                />
              </div>
            </>
          )}
          <div className="col-span-2">
            <Label value="Customise Labels" />

            <div className="flex gap-6 mt-2">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="customise_labels"
                  value="yes"
                  checked={formData.customise_labels === 'yes'}
                  onChange={handleChange}
                />
                Yes
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="customise_labels"
                  value="no"
                  checked={formData.customise_labels === 'no'}
                  onChange={handleChange}
                />
                No
              </label>
            </div>
          </div>
          {formData.company_type !== 'end customer' && (
            <div className="col-span-4">
              <Label value="Commission" />
              <TextInput
                name="commission"
                value={formData.commission}
                placeholder="Enter Commission"
                onChange={handleChange}
              />
            </div>
          )}

          <div className="col-span-6">
            <Label value="Insurance" />
            <select
              name="insurance"
              value={formData.insurance}
              className="w-full border border-gray-500 p-2 rounded-md"
              onChange={handleChange}
            >
              <option value="">Select Insurance</option>
              <option value="0.1%">0.1%</option>
              <option value="Nil">Nil</option>
              <option value="own_policy">Own Policy</option>
            </select>
          </div>

          {['own_policy'].includes(formData.insurance) && (
            <div className="col-span-6">
              <Label value="Remark" />
              <Textarea
                value={formData.insurance_remark}
                name="insurance_remark"
                placeholder="Enter remark"
                onChange={handleChange}
              />
            </div>
          )}

          {/* Expected Delivery Date */}
          <div className="col-span-6">
            <Label value="Expected Delivery Date" />
            <TextInput
              type="date"
              name="expected_delivery_date"
              value={formData.expected_delivery_date || ''}
              onChange={handleChange}
            />
          </div>

          <div className="col-span-6">
            <Label value="Priority" />

            <Select
              options={priorityOptions}
              formatOptionLabel={formatOptionLabel}
              value={priorityOptions.find((opt) => opt.value === formData.priority)}
              onChange={(selected: any) =>
                setFormData({
                  ...formData,
                  priority: selected?.value,
                })
              }
            />
          </div>

          <div className="col-span-12">
            <Label value="Remark" />
            <Textarea
              name="po_remark"
              value={formData.po_remark}
              placeholder="Enter remark"
              onChange={handleChange}
            />
          </div>

          <div className="col-span-12 flex justify-end gap-2">
            <Button color="gray" onClick={() => setOpenModal(false)}>
              Cancel
            </Button>
            <Button color="primary" type="submit" isProcessing={submitting} disabled={submitting}>
              {submitting ? 'Saving...' : 'Update'}
            </Button>
          </div>
        </form>
      </Modal.Body>
    </Modal>
  );
};

export default PurchaseOrderEditModal;
