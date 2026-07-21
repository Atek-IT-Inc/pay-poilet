import React, { useState } from 'react';
import { BarChart3, TrendingUp, Calendar, Users, DollarSign, Clock, FileText, Download } from 'lucide-react';
import { useRoleAccess } from '../components/RoleBasedRoute';

export default function Reports() {
  const { isAccountant } = useRoleAccess();
  const [selectedReport, setSelectedReport] = useState('compliance');
  const [dateRange, setDateRange] = useState('last-30-days');

  const allReports = [
    {
      id: 'compliance',
      name: 'Timesheet Compliance',
      icon: Clock,
      description: 'Track timesheet submission rates and deadlines'
    },
    {
      id: 'aging',
      name: 'Invoice Aging',
      icon: FileText,
      description: 'Analyze invoice payment patterns and overdue amounts'
    },
    {
      id: 'profit',
      name: 'Profit Analysis',
      icon: TrendingUp,
      description: 'View profit margins by consultant and project'
    },
    {
      id: 'payment-cycle',
      name: 'Payment Cycle',
      icon: Calendar,
      description: 'Average time from invoice to payment'
    },
    {
      id: 'advances',
      name: 'Advance Summary',
      icon: DollarSign,
      description: 'Outstanding advances and recovery status'
    },
    {
      id: 'salary-expense',
      name: 'Salary Expense',
      icon: Users,
      description: 'Monthly salary payouts and tax analysis'
    }
  ];

  // Filter reports based on user role
  const reports = isAccountant
    ? allReports.filter(report => report.id !== 'profit')
    : allReports;

  const complianceData = [
    { consultant: 'John Smith', onTime: 8, late: 2, total: 10, rate: '80%' },
    { consultant: 'Sarah Johnson', onTime: 9, late: 1, total: 10, rate: '90%' },
    { consultant: 'Michael Brown', onTime: 10, late: 0, total: 10, rate: '100%' }
  ];

  const agingData = [
    { range: '0-30 days', count: 5, amount: 25000 },
    { range: '31-60 days', count: 3, amount: 18000 },
    { range: '61-90 days', count: 2, amount: 12000 },
    { range: '90+ days', count: 1, amount: 3400 }
  ];

  const profitData = [
    { consultant: 'John Smith', revenue: 34000, cost: 26000, profit: 8000, margin: '23.5%' },
    { consultant: 'Sarah Johnson', revenue: 72000, cost: 56000, profit: 16000, margin: '22.2%' },
    { consultant: 'Michael Brown', revenue: 57000, cost: 45000, profit: 12000, margin: '21.1%' }
  ];

  const renderReportContent = () => {
    switch (selectedReport) {
      case 'compliance':
        return (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Timesheet Compliance Rate</h3>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Consultant
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        On Time
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Late
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Total
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Compliance Rate
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {complianceData.map((item, index) => (
                      <tr key={index}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {item.consultant}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-green-600">
                          {item.onTime}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600">
                          {item.late}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.total}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                            parseInt(item.rate) >= 90 ? 'bg-green-100 text-green-800' :
                            parseInt(item.rate) >= 80 ? 'bg-yellow-100 text-yellow-800' :
                            'bg-red-100 text-red-800'
                          }`}>
                            {item.rate}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );

      case 'aging':
        return (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Invoice Aging Analysis</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {agingData.map((item, index) => (
                  <div key={index} className="bg-gray-50 rounded-lg p-4">
                    <div className="text-sm font-medium text-gray-600">{item.range}</div>
                    <div className="text-2xl font-bold text-gray-900">{item.count}</div>
                    <div className="text-sm text-gray-500">${item.amount.toLocaleString()}</div>
                  </div>
                ))}
              </div>
              <div className="h-64 bg-gray-100 rounded-lg flex items-center justify-center">
                <div className="text-center">
                  <BarChart3 className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                  <p className="text-gray-500">Chart visualization would appear here</p>
                </div>
              </div>
            </div>
          </div>
        );

      case 'profit':
        // Prevent Accountant users from accessing profit data
        if (isAccountant) {
          return (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="text-center py-8">
                <p className="text-gray-500">Access denied. You don't have permission to view profit information.</p>
              </div>
            </div>
          );
        }
        return (
          <div className="space-y-6">
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Profit Analysis by Consultant</h3>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Consultant
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Revenue
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Cost
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Profit
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Margin
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {profitData.map((item, index) => (
                      <tr key={index}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {item.consultant}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          ${item.revenue.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600">
                          ${item.cost.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-green-600">
                          ${item.profit.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">
                            {item.margin}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-center py-12">
              <BarChart3 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">Report Coming Soon</h3>
              <p className="text-gray-500">This report is under development and will be available soon.</p>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Reports & Analytics</h1>
        <p className="text-gray-600">Detailed insights into your consultant operations</p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0 md:space-x-4">
          <div className="flex space-x-4">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="last-7-days">Last 7 days</option>
              <option value="last-30-days">Last 30 days</option>
              <option value="last-90-days">Last 90 days</option>
              <option value="this-month">This month</option>
              <option value="last-month">Last month</option>
              <option value="this-quarter">This quarter</option>
              <option value="custom">Custom range</option>
            </select>
            <select className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent">
              <option value="">All Consultants</option>
              <option value="john">John Smith</option>
              <option value="sarah">Sarah Johnson</option>
            </select>
          </div>
          <button className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 flex items-center space-x-2 transition-colors">
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Report Navigation */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg shadow">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">Available Reports</h3>
            </div>
            <nav className="p-2">
              {reports.map((report) => (
                <button
                  key={report.id}
                  onClick={() => setSelectedReport(report.id)}
                  className={`w-full text-left px-4 py-3 rounded-lg mb-1 transition-colors ${
                    selectedReport === report.id
                      ? 'bg-blue-50 text-blue-700 border-l-4 border-blue-500'
                      : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center">
                    <report.icon className="h-5 w-5 mr-3 flex-shrink-0" />
                    <div>
                      <div className="font-medium">{report.name}</div>
                      <div className="text-xs text-gray-500 mt-1">{report.description}</div>
                    </div>
                  </div>
                </button>
              ))}
            </nav>
          </div>
        </div>

        {/* Report Content */}
        <div className="lg:col-span-3">
          {renderReportContent()}
        </div>
      </div>
    </div>
  );
}