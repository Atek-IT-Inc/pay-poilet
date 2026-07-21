import React from 'react';
import EnhancedTierManagement from './EnhancedTierManagement';

export default function SuperAdminPlanTiers() {
  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm p-6">
        <h2 className="text-2xl font-bold text-gray-900">Plan Tiers Management</h2>
        <p className="text-gray-600 mt-2">Configure subscription plans, pricing, and feature limits</p>
      </div>

      {/* Tier Management Component */}
      <div className="w-full">
        <EnhancedTierManagement />
      </div>
    </div>
  );
}

