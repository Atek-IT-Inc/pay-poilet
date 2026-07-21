import React from 'react';
import { X } from 'lucide-react';
import type { ConsultantWithCompany, TimesheetWithConsultant } from '../types/database';
import logoImage from '../assets/logo.png';
import { convertImageToDataUrlWithFallback } from '../utils/pdfUtils';
import { useProject } from '../context/ProjectContext';
import { formatDateUS } from '../utils/dateFormatting';

interface InvoicePreviewProps {
  isOpen: boolean;
  onClose: () => void;
  consultant: ConsultantWithCompany;
  timesheet: TimesheetWithConsultant;
  invoiceNumber: string;
  invoiceDate: string;
}

export default function InvoicePreview({
  isOpen,
  onClose,
  consultant,
  timesheet,
  invoiceNumber,
  invoiceDate
}: InvoicePreviewProps) {
  if (!isOpen) return null;

  const { currentProject } = useProject();
  const [logoDataUrl, setLogoDataUrl] = React.useState<string>(logoImage);

  const formatPeriodMonth = (startDate: string) => {
    const date = new Date(startDate);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const periodMonth = formatPeriodMonth(timesheet.period_start);

  React.useEffect(() => {
    let isMounted = true;
    const loadLogo = async () => {
      const dataUrl = await convertImageToDataUrlWithFallback(
        currentProject?.logo_url || logoImage,
        logoImage
      );
      if (isMounted) setLogoDataUrl(dataUrl);
    };
    loadLogo();
    return () => { isMounted = false; };
  }, [currentProject?.logo_url]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999] p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex justify-between items-center p-6 border-b">
          <h2 className="text-xl font-semibold text-gray-900">Invoice Preview</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <X className="h-6 w-6" />
          </button>
        </div>



        {/* Invoice Content */}
        <div id="invoice-content" className="p-8 bg-white">
          {/* Header Section */}
          <div className="flex justify-between items-start mb-8">
            {/* Left side - Logo and Company */}
            <div className="flex flex-col">
              <div className="h-28 w-28 mb-4 bg-white flex items-center justify-center">
              <img src={logoDataUrl} alt="ATEK" className="max-h-full max-w-full object-contain" />

              </div>

            </div>

            {/* Right side - Invoice Info */}
            <div className="text-right">
              <h1 className="text-3xl font-bold text-gray-900 mb-4">INVOICE</h1>
              <div className="space-y-1 text-sm">
                <div><span className="font-medium">DATE:</span> {formatDateUS(invoiceDate)}</div>
                <div><span className="font-medium">INVOICE #:</span> {invoiceNumber}</div>
                <div><span className="font-medium">Employee Name:</span> {consultant.name}</div>
                <div><span className="font-medium">Invoice for the Month:</span> {periodMonth}</div>
              </div>
            </div>
          </div>

          {/* Billing Information Section */}
          <div className="grid grid-cols-2 gap-8 mb-8">
            {/* Bill To */}
            <div>
              <h3 className="font-bold text-gray-900 mb-2">BILL TO</h3>
              <div className="text-sm space-y-1">
                <div className="font-medium">{consultant.company?.name}</div>
                <div className="whitespace-pre-line">{consultant.company?.address}</div>
              </div>
            </div>

            {/* Service By */}
            <div>
              <h3 className="font-bold text-gray-900 mb-2">SERVICE BY</h3>
              <div className="text-sm space-y-1">
                <div className="font-medium">Atek IT Inc</div>
                <div>7460 Warren Pkwy,</div>
                <div>Suite 100</div>
                <div>Frisco, TX 75034</div>
              </div>
            </div>
          </div>

          {/* Job/Project Info */}
          <div className="mb-6">
            <div className="text-sm">
              <span className="font-medium">Job or Project:</span> Due on receipt
            </div>
          </div>

          {/* Invoice Details Table */}
          <div className="border border-gray-300 mb-8">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left font-bold text-gray-900 border-b border-gray-300">
                    DESCRIPTION
                  </th>
                  <th className="px-4 py-3 text-right font-bold text-gray-900 border-b border-gray-300">
                    AMOUNT
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="px-4 py-4 border-b border-gray-300">
                    <div className="space-y-1">
                      <div className="font-medium">
                        {new Date(timesheet.period_start).toLocaleDateString()} -- {new Date(timesheet.period_end).toLocaleDateString()}
                      </div>
                      <div className="text-sm text-gray-600">
                        {timesheet.hours_worked} hours at ${timesheet.pay_rate_snapshot.toLocaleString()} per hour
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-right border-b border-gray-300">
                    <div className="font-bold">TOTAL ${timesheet.total_billed.toLocaleString()}</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="text-center text-sm space-y-2">
            <div className="font-medium">Make all checks payable to Atek IT Inc. Thank you for your business!</div>
            <div className="text-gray-600">10015 Bowling Green Dr, Frisco, TX 75035</div>
            <div className="text-gray-400 text-xs mt-4">Powered by PayPilot</div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex justify-end space-x-3 p-6 border-t bg-gray-50">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
          >
            Close
          </button>
          <button
            onClick={() => {
              // Trigger download from parent component
              const event = new CustomEvent('downloadPDF');
              window.dispatchEvent(event);
            }}
            className="px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 transition-colors"
          >
            Download PDF
          </button>
        </div>
      </div>
    </div>
  );
}
