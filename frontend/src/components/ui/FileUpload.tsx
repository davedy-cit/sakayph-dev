// File Upload Component
import React, { useCallback, useRef } from 'react';
import { Upload, X, FileIcon, ImageIcon, AlertCircle } from 'lucide-react';
import { useFileUpload } from '../../hooks';

interface FileUploadProps {
  field: string;
  label: string;
  accept?: string;
  maxSize?: number; // in bytes
  allowedTypes?: string[];
  multiple?: boolean;
  required?: boolean;
  preview?: boolean;
  onFileSelect?: (files: File[]) => void;
}

export const FileUpload: React.FC<FileUploadProps> = ({
  field,
  label,
  accept = 'image/*,application/pdf',
  maxSize = 10 * 1024 * 1024, // 10MB
  allowedTypes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'],
  multiple = false,
  required = false,
  preview = true,
  onFileSelect,
}) => {
  const { addFile, removeFile, getFile, getPreview, getError } = useFileUpload();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isDragging = useRef(false);

  const file = getFile(field);
  const previewUrl = getPreview(field);
  const error = getError(field);

  const handleFileSelect = useCallback((selectedFiles: FileList | File[]) => {
    const filesArray = Array.from(selectedFiles);

    if (multiple) {
      filesArray.forEach((file) => addFile(`${field}_${Date.now()}_${Math.random()}`, file, maxSize, allowedTypes));
    } else if (filesArray.length > 0) {
      addFile(field, filesArray[0], maxSize, allowedTypes);
    }

    if (onFileSelect) {
      onFileSelect(filesArray);
    }
  }, [addFile, field, maxSize, allowedTypes, multiple, onFileSelect]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      handleFileSelect(e.target.files);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isDragging.current = true;
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isDragging.current = false;
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isDragging.current = false;

    if (e.dataTransfer.files) {
      handleFileSelect(e.dataTransfer.files);
    }
  };

  const handleRemove = () => {
    removeFile(field);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getFileIcon = (type: string) => {
    if (type.startsWith('image/')) return <ImageIcon className="w-8 h-8" />;
    return <FileIcon className="w-8 h-8" />;
  };

  if (file && preview && previewUrl) {
    return (
      <div className="relative group">
        <div className="relative aspect-video rounded-xl overflow-hidden border-2 border-gray-200 bg-gray-50">
          {previewUrl.startsWith('data:image') ? (
            <img src={previewUrl} alt={file.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400">
              {getFileIcon(file.type)}
            </div>
          )}

          {/* Remove button on hover */}
          <button
            type="button"
            onClick={handleRemove}
            className="absolute top-2 right-2 p-1.5 bg-red-600 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-700"
            aria-label="Remove file"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between text-sm">
          <span className="text-gray-700 truncate max-w-[200px]">{file.name}</span>
          <span className="text-gray-500">{formatFileSize(file.size)}</span>
        </div>

        {error && (
          <p className="mt-1 text-sm text-red-600 flex items-center gap-1">
            <AlertCircle className="w-4 h-4" />
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="w-full">
      <label className="block text-sm font-medium text-gray-700 mb-1.5">
        {label} {required && <span className="text-red-500">*</span>}
      </label>

      <div
        className={`
          relative border-2 border-dashed rounded-xl p-8 text-center transition-all duration-200
          ${isDragging.current ? 'border-sakay-green bg-green-50' : 'border-gray-300 hover:border-sakay-green hover:bg-green-50'}
          ${error ? 'border-red-500 bg-red-50' : ''}
        `}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          onChange={handleInputChange}
          disabled={!!file && !multiple}
          aria-label={label}
        />

        <div className="flex flex-col items-center gap-3">
          <div className={`
            w-16 h-16 rounded-full flex items-center justify-center
            ${isDragging.current ? 'bg-sakay-green text-white' : 'bg-gray-100 text-gray-400'}
          `}>
            <Upload className="w-8 h-8" />
          </div>

          <div>
            <p className="text-gray-700 font-medium">
              {isDragging.current ? 'Drop files here' : 'Click or drag & drop to upload'}
            </p>
            <p className="text-sm text-gray-500 mt-1">
              {multiple ? 'Multiple files' : 'Single file'} • Max {maxSize / (1024 * 1024)}MB • {allowedTypes.map(t => t.split('/')[1]).join(', ').toUpperCase()}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <p className="mt-1.5 text-sm text-red-600 flex items-center gap-1">
          <AlertCircle className="w-4 h-4" />
          {error}
        </p>
      )}
    </div>
  );
};

// Multi-file upload for documents
export const DocumentUploader: React.FC<{
  documents: { field: string; label: string; required?: boolean }[];
  onChange: (field: string, file: File | null) => void;
  className?: string;
}> = ({ documents, onChange, className = '' }) => {
  return (
    <div className={`space-y-4 ${className}`}>
      {documents.map((doc) => (
        <FileUpload
          key={doc.field}
          field={doc.field}
          label={doc.label}
          required={doc.required}
          accept="image/*,application/pdf"
          onFileSelect={(files) => {
            if (files.length > 0) {
              onChange(doc.field, files[0]);
            }
          }}
        />
      ))}
    </div>
  );
};