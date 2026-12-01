// Badge Component
import React from 'react';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'gray' | 'primary';
type BadgeSize = 'sm' | 'md' | 'lg';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: BadgeSize;
  className?: string;
  dot?: boolean;
}

const variantClasses: Record<BadgeVariant, string> = {
  success: 'bg-green-100 text-green-800',
  warning: 'bg-yellow-100 text-yellow-800',
  danger: 'bg-red-100 text-red-800',
  info: 'bg-blue-100 text-blue-800',
  gray: 'bg-gray-100 text-gray-800',
  primary: 'bg-sakay-green text-white',
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-xs',
  md: 'px-2.5 py-0.5 text-sm',
  lg: 'px-3 py-1 text-base',
};

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'gray',
  size = 'md',
  className = '',
  dot = false
}) => (
  <span className={`
    inline-flex items-center gap-1.5 rounded-full font-medium
    ${variantClasses[variant]} ${sizeClasses[size]} ${className}
  `}>
    {dot && (
      <span className={`
        w-1.5 h-1.5 rounded-full
        ${variant === 'success' ? 'bg-green-500' :
          variant === 'warning' ? 'bg-yellow-500' :
          variant === 'danger' ? 'bg-red-500' :
          variant === 'info' ? 'bg-blue-500' :
          variant === 'primary' ? 'bg-white/30' : 'bg-gray-500'}
      `} />
    )}
    {children}
  </span>
);

// Status-specific badges
export const StatusBadge: React.FC<{
  status: string;
  type: 'accreditation' | 'vehicle' | 'document' | 'inspection' | 'franchise' | 'training';
  className?: string
}> = ({ status, type, className = '' }) => {
  const getVariant = (): BadgeVariant => {
    switch (type) {
      case 'accreditation':
        switch (status) {
          case 'verified': return 'success';
          case 'pending': case 'document_review': return 'warning';
          case 'rejected': case 'suspended': return 'danger';
          case 'expired': return 'gray';
          default: return 'gray';
        }
      case 'vehicle':
        switch (status) {
          case 'active': return 'success';
          case 'maintenance': return 'warning';
          case 'inactive': return 'gray';
          case 'retired': return 'danger';
          default: return 'gray';
        }
      case 'document':
        switch (status) {
          case 'approved': return 'success';
          case 'pending': return 'warning';
          case 'rejected': return 'danger';
          case 'expired': return 'gray';
          default: return 'gray';
        }
      case 'inspection':
        switch (status) {
          case 'passed': return 'success';
          case 'conditional': return 'warning';
          case 'failed': return 'danger';
          default: return 'gray';
        }
      case 'franchise':
        switch (status) {
          case 'active': return 'success';
          case 'expired': return 'danger';
          case 'suspended': case 'revoked': return 'warning';
          default: return 'gray';
        }
      case 'training':
        return 'info';
      default:
        return 'gray';
    }
  };

  const getLabel = () => {
    return status.split('_').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ');
  };

  return <Badge variant={getVariant()} dot={true} className={className}>{getLabel()}</Badge>;
};