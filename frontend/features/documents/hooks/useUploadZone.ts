
"use client";

import { useEffect, useRef, useState } from "react";
import { VALIDATION_DISMISS_MS } from "@/features/documents/constants";
import type { UseUploadZoneOptions } from "@/features/documents/types/documents";
import { validatePdfFile } from "@/utils/validation";

export function useUploadZone({
  disabled,
  uploading,
  onFileSelected,
}: UseUploadZoneOptions) {
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [selectedPreview, setSelectedPreview] = useState<{
    name: string;
    size: number;
  } | null>(null);
  const mountedRef = useRef(true);
  const validationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isInteractive = !disabled && !uploading;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (validationTimerRef.current !== null) {
        clearTimeout(validationTimerRef.current);
        validationTimerRef.current = null;
      }
    };
  }, []);

  function clearValidationTimer() {
    if (validationTimerRef.current !== null) {
      clearTimeout(validationTimerRef.current);
      validationTimerRef.current = null;
    }
  }

  function clearValidationError() {
    clearValidationTimer();
    setValidationError(null);
  }

  useEffect(() => {
    if (!uploading) {
      return;
    }
    clearValidationTimer();
    setValidationError(null);
  }, [uploading]);

  function showValidationError(message: string) {
    clearValidationTimer();
    setValidationError(message);
    validationTimerRef.current = setTimeout(() => {
      validationTimerRef.current = null;
      if (!mountedRef.current) {
        return;
      }
      setValidationError(null);
    }, VALIDATION_DISMISS_MS);
  }

  function acceptFile(file: File | undefined) {
    if (!file || !isInteractive) {
      return;
    }
    const message = validatePdfFile(file);
    if (message) {
      setSelectedPreview(null);
      showValidationError(message);
      return;
    }
    clearValidationError();
    setSelectedPreview({ name: file.name, size: file.size });
    onFileSelected(file);
  }

  return {
    isDragging,
    setIsDragging,
    validationError,
    selectedPreview,
    isInteractive,
    clearValidationError,
    acceptFile,
  };
}
