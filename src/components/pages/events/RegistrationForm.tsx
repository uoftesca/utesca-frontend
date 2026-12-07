"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  CircleAlert,
  CircleCheck,
  Loader2,
  Upload,
  ArrowLeft,
} from "lucide-react";
import Link from "next/link";
import imageCompression from "browser-image-compression";

import { publicApi } from "@/lib/public-api";
import { useUploadThing } from "@/lib/uploadthing";
import {
  PublicEventDetail,
  RegistrationFormField,
  RegistrationFormMode,
  RegistrationFormSchema,
  RegistrationSubmitRequest,
} from "@/types/registration";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { isApplicantEditableField } from "@/lib/registration-form";
import {
  EditRegistrationHeader,
  InitialRegistrationHeader,
} from "./RegistrationFormHeader";
import { ZeffyEmbed } from "./ZeffyEmbed";

type RegistrationFormProps = {
  readonly event: PublicEventDetail;
  readonly slug: string;
  readonly mode: RegistrationFormMode;
  readonly initialValues?: Record<string, unknown>;
  readonly registrationId?: string;
};

type FieldErrors = Record<string, string[]>;
type FileUploadState = {
  status:
    "idle" | "compressing" | "uploading" | "uploaded" | "error" | "deleting";
  file?: File;
  url?: string;
  fileId?: string;
  error?: string;
};

async function compressImageFile(
  file: File,
  maxSizeBytes: number,
): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  const isHeic = file.type === "image/heic" || file.type === "image/heif";
  return imageCompression(file, {
    maxSizeMB: maxSizeBytes / (1024 * 1024),
    maxWidthOrHeight: 1920,
    useWebWorker: true,
    fileType: isHeic ? "image/jpeg" : file.type,
  });
}

function getDefaultValue(field: RegistrationFormField) {
  if (field.type === "checkbox") return [] as string[];
  if (field.type === "select" || field.type === "radio") return "";
  return "";
}

function validateCheckboxField(required: boolean, value: unknown) {
  const list = Array.isArray(value) ? value : [];
  if (required && list.length === 0) {
    return ["Please select at least one option."];
  }
  return [];
}

function validateFileField(
  required: boolean,
  uploadState: FileUploadState | undefined,
): string[] {
  if (required && (!uploadState || uploadState.status !== "uploaded")) {
    return ["This file is required."];
  }
  return [];
}

function formatAllowedTypes(allowedTypes: string[] | undefined): string {
  if (!allowedTypes?.length) return "PDF or image";
  const labels: Record<string, string> = {
    "application/pdf": "PDF",
    "image/jpeg": "JPEG",
    "image/png": "PNG",
    "image/webp": "WebP",
    "image/heic": "HEIC",
    "image/heif": "HEIF",
  };
  return allowedTypes.map((t) => labels[t] ?? t).join(", ");
}

function getFileKeyFromUrl(url: string | undefined) {
  if (!url) return null;
  const parts = url.split("/");
  const last = parts.at(-1);
  return last?.split("?")[0] || null;
}

function validateTextField(
  required: boolean,
  validation: RegistrationFormField["validation"] | undefined,
  value: unknown,
) {
  const errors: string[] = [];
  const text = typeof value === "string" ? value.trim() : "";

  if (required && !text) {
    errors.push("This field is required.");
  }
  if (validation?.minLength && text.length < validation.minLength) {
    errors.push(`Must be at least ${validation.minLength} characters.`);
  }
  if (validation?.maxLength && text.length > validation.maxLength) {
    errors.push(`Must be at most ${validation.maxLength} characters.`);
  }
  if (validation?.pattern) {
    try {
      const regex = new RegExp(validation.pattern);
      if (text && !regex.test(text)) {
        errors.push("Invalid format.");
      }
    } catch {
      // ignore invalid regex
    }
  }

  return errors;
}

function validateField(
  field: RegistrationFormField,
  value: unknown,
  fileUploadState?: FileUploadState,
): string[] {
  const { required, validation } = field;

  if (field.type === "checkbox") {
    return validateCheckboxField(required ?? false, value);
  }
  if (field.type === "file") {
    return validateFileField(required ?? false, fileUploadState);
  }
  return validateTextField(required ?? false, validation, value);
}

export function RegistrationForm({
  event,
  slug,
  mode,
  initialValues = {},
  registrationId,
}: RegistrationFormProps) {
  const schema: RegistrationFormSchema | null =
    event.registrationFormSchema ?? null;

  const [formValues, setFormValues] = useState<Record<string, unknown>>(() => {
    const initial: Record<string, unknown> = {};
    schema?.fields.forEach((field) => {
      initial[field.id] = initialValues[field.id] ?? getDefaultValue(field);
    });
    return initial;
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [activeDropField, setActiveDropField] = useState<string | null>(null);
  const [fileUploads, setFileUploads] = useState<
    Record<string, FileUploadState>
  >({});

  const uploadSessionId = useMemo(
    () =>
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}`,
    [],
  );

  const { startUpload } = useUploadThing("resumeUploader", {
    onUploadError: () => undefined,
  });

  if (!schema) {
    return (
      <div className="w-full max-w-3xl space-y-4">
        <Button variant="ghost" size="lg" asChild className="-ml-4">
          <Link href="/events" className="inline-flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Events
          </Link>
        </Button>
        <p className="text-2xl font-semibold text-primary">
          Registration unavailable
        </p>
        <p className="text-base text-muted-foreground">
          This event does not yet have a published registration form.
        </p>
      </div>
    );
  }

  const isClosed = (() => {
    if (mode === RegistrationFormMode.Edit) return false;
    if (!event.registrationDeadline) return false;
    const deadline = new Date(event.registrationDeadline);
    return (
      Number.isFinite(deadline.getTime()) && deadline.getTime() < Date.now()
    );
  })();

  const isProtectedField = (field: RegistrationFormField) =>
    mode === RegistrationFormMode.Edit &&
    !isApplicantEditableField(schema, field);
  const isFieldDisabled = (field: RegistrationFormField) =>
    submitting || isClosed || isProtectedField(field);

  const scrollToFormError = (fieldId?: string) => {
    requestAnimationFrame(() => {
      const target = fieldId
        ? document.getElementById(`registration-field-${fieldId}`)
        : document.getElementById("registration-form");
      target?.scrollIntoView({
        behavior: "smooth",
        block: fieldId ? "center" : "start",
      });
    });
  };

  if (isClosed) {
    return (
      <div className="w-full max-w-5xl space-y-6">
        <InitialRegistrationHeader event={event} closed />

        <Alert className="border-amber-300 bg-amber-50 text-amber-900">
          <AlertTitle>Registration is closed</AlertTitle>
          <AlertDescription>
            This form is no longer accepting responses.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const handleTextChange = (fieldId: string, value: string) => {
    setFormValues((prev) => ({ ...prev, [fieldId]: value }));
  };

  const handleCheckboxChange = (
    fieldId: string,
    option: string,
    checked: boolean,
  ) => {
    setFormValues((prev) => {
      const current = Array.isArray(prev[fieldId])
        ? (prev[fieldId] as string[])
        : [];
      const next = checked
        ? Array.from(new Set([...current, option]))
        : current.filter((item) => item !== option);
      return { ...prev, [fieldId]: next };
    });
  };

  const deleteHostedFile = async (uploadState: FileUploadState) => {
    const fileKey = getFileKeyFromUrl(uploadState.url);
    if (!fileKey) return;

    try {
      const response = await fetch("/api/uploadthing/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileKey }),
      });
      if (!response.ok) {
        console.warn("Failed to delete replaced file from UploadThing", fileKey);
      }
    } catch (error) {
      console.warn("Failed to delete replaced file from UploadThing", error);
    }
  };

  const deleteUploadedFile = async (
    fieldId: string,
    uploadState: FileUploadState,
  ) => {
    if (!uploadState.fileId) return;

    await publicApi.deleteRegistrationFile(slug, uploadState.fileId, {
      uploadSessionId,
      fieldName: fieldId,
    });
    await deleteHostedFile(uploadState);
  };

  const handleFileUpload = async (fieldId: string, file: File | null) => {
    if (!file) {
      setFileUploads((prev) => ({
        ...prev,
        [fieldId]: { status: "idle" },
      }));
      setFormValues((prev) => ({ ...prev, [fieldId]: "" }));
      return;
    }

    const previousUpload = fileUploads[fieldId];
    const fieldDef = schema.fields.find((f) => f.id === fieldId);
    const maxSize = fieldDef?.validation?.maxSize ?? 8_388_608;
    const allowedTypes = fieldDef?.validation?.allowedTypes ?? [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/heic",
      "image/heif",
    ];
    if (!allowedTypes.includes(file.type)) {
      setFileUploads((prev) => ({
        ...prev,
        [fieldId]: { status: "error", file, error: "Unsupported file type." },
      }));
      return;
    }

    let fileToUpload = file;
    if (file.type.startsWith("image/")) {
      setFileUploads((prev) => ({
        ...prev,
        [fieldId]: { status: "compressing", file },
      }));
      try {
        fileToUpload = await compressImageFile(file, maxSize);
      } catch {
        setFileUploads((prev) => ({
          ...prev,
          [fieldId]: {
            status: "error",
            file,
            error: "Compression failed. Please try again.",
          },
        }));
        return;
      }
    }

    if (fileToUpload.size > maxSize) {
      const maxMB = Math.round(maxSize / (1024 * 1024));
      setFileUploads((prev) => ({
        ...prev,
        [fieldId]: {
          status: "error",
          file,
          error: `File must be under ${maxMB}MB even after compression.`,
        },
      }));
      return;
    }

    setFileUploads((prev) => ({
      ...prev,
      [fieldId]: { status: "uploading", file },
    }));

    try {
      const uploadRes = await startUpload([fileToUpload]);
      const uploaded = uploadRes?.[0];

      if (!uploaded?.ufsUrl) {
        throw new Error("Upload failed. Please try again.");
      }

      const meta = await publicApi.uploadRegistrationFile(slug, {
        uploadSessionId,
        fieldName: fieldId,
        fileUrl: uploaded.ufsUrl,
        fileName: file.name,
        fileSize: fileToUpload.size,
        mimeType: fileToUpload.type,
        eventId: event.id,
      });
      const returnedFileId = meta.fileId;

      if (previousUpload?.status === "uploaded" && previousUpload.fileId) {
        await deleteHostedFile(previousUpload);
      }

      setFileUploads((prev) => ({
        ...prev,
        [fieldId]: {
          status: "uploaded",
          file,
          url: uploaded.ufsUrl,
          fileId: returnedFileId,
        },
      }));
      setFormValues((prev) => ({ ...prev, [fieldId]: file.name }));
    } catch (err) {
      setFileUploads((prev) => ({
        ...prev,
        [fieldId]: {
          status: "error",
          file,
          error:
            err instanceof Error
              ? err.message
              : "Upload failed. Please try again.",
        },
      }));
    }
  };

  const handleFileChange = (fieldId: string, fileList: FileList | null) => {
    const file = fileList?.[0] ?? null;
    handleFileUpload(fieldId, file);
  };

  const validateAll = () => {
    const errors: FieldErrors = {};
    schema.fields.forEach((field) => {
      if (isFieldDisabled(field)) return;
      const errs = validateField(
        field,
        formValues[field.id],
        field.type === "file" ? fileUploads[field.id] : undefined,
      );
      if (errs.length) errors[field.id] = errs;
    });
    setFieldErrors(errors);
    return errors;
  };

  const renderTextareaField = (
    field: RegistrationFormField,
    value: unknown,
  ) => {
    const textValue = typeof value === "string" ? value : "";
    const minLength = field.validation?.minLength;
    const maxLength = field.validation?.maxLength;

    return (
      <div className="flex flex-col gap-1.5">
        <Textarea
          value={textValue}
          placeholder={field.placeholder}
          disabled={isFieldDisabled(field)}
          onChange={(e) => handleTextChange(field.id, e.target.value)}
        />
        {(minLength || maxLength) && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{minLength ? `Minimum ${minLength} characters.` : ""}</span>
            <span>
              {maxLength
                ? `${textValue.length}/${maxLength}`
                : `${textValue.length} characters`}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderSelectField = (field: RegistrationFormField, value: unknown) => (
    <Select
      value={typeof value === "string" ? value : ""}
      onValueChange={(v) => handleTextChange(field.id, v)}
      disabled={isFieldDisabled(field)}
    >
      <SelectTrigger>
        <SelectValue placeholder="Select an option" />
      </SelectTrigger>
      <SelectContent>
        {field.options?.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const renderRadioField = (field: RegistrationFormField, value: unknown) => (
    <RadioGroup
      value={typeof value === "string" ? value : ""}
      onValueChange={(v) => handleTextChange(field.id, v)}
      disabled={isFieldDisabled(field)}
      className="grid gap-3"
    >
      {field.options?.map((option) => (
        <label
          key={option}
          className="flex items-center gap-3 text-base text-foreground"
        >
          <RadioGroupItem value={option} />
          <span>{option}</span>
        </label>
      ))}
    </RadioGroup>
  );

  const renderCheckboxField = (
    field: RegistrationFormField,
    value: unknown,
  ) => (
    <div className="flex flex-col gap-2">
      {field.options?.map((option) => {
        const list = Array.isArray(value) ? (value as string[]) : [];
        const checked = list.includes(option);
        return (
          <label
            key={option}
            className="flex items-center gap-3 text-base text-foreground"
          >
            <Checkbox
              checked={checked}
              onCheckedChange={(checkedValue) =>
                handleCheckboxChange(field.id, option, checkedValue === true)
              }
              disabled={isFieldDisabled(field)}
            />
            <span>{option}</span>
          </label>
        );
      })}
    </div>
  );

  const renderFileField = (field: RegistrationFormField) => {
    const uploadState = fileUploads[field.id] ?? { status: "idle" as const };
    const isBusy =
      isFieldDisabled(field) ||
      uploadState.status === "uploading" ||
      uploadState.status === "compressing";
    const deleteInFlight = uploadState.status === "deleting";

    let uploadLabel = "Upload a file";
    if (uploadState.status === "compressing") uploadLabel = "Compressing...";
    else if (uploadState.status === "uploading") uploadLabel = "Uploading...";

    return (
      <div className="flex flex-col gap-2">
        <label
          htmlFor={`file-${field.id}`}
          className={`flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center text-base transition ${
            activeDropField === field.id
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/40 hover:border-primary/70"
          } ${isBusy ? "opacity-60" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setActiveDropField(field.id);
          }}
          onDragLeave={() => setActiveDropField(null)}
          onDrop={(e) => {
            e.preventDefault();
            if (isFieldDisabled(field)) return;
            handleFileChange(field.id, e.dataTransfer.files);
            setActiveDropField(null);
          }}
        >
          <Upload className="h-5 w-5 text-primary" />
          <div className="flex flex-col">
            <span className="font-medium text-base">{uploadLabel}</span>
            <span className="text-sm text-muted-foreground">
              {uploadState.file?.name ?? "Drag and drop or click to choose"}
            </span>
          </div>
        </label>
        <Input
          id={`file-${field.id}`}
          type="file"
          accept={field.validation?.allowedTypes?.join(",")}
          disabled={isBusy}
          className="hidden"
          onChange={(e) => handleFileChange(field.id, e.target.files)}
        />
        <span className="text-sm text-muted-foreground">
          {mode === RegistrationFormMode.Edit
            ? "File uploads cannot be changed. Your existing file will be kept."
            : `${formatAllowedTypes(field.validation?.allowedTypes)}, max ${Math.round((field.validation?.maxSize ?? 8_388_608) / (1024 * 1024))}MB. Files are stored after successful upload.`}
        </span>
        {uploadState.status === "uploaded" && uploadState.file && (
          <div className="flex items-center justify-between text-sm">
            <div className="text-emerald-700 inline-flex items-center gap-1">
              <CircleCheck className="h-4 w-4" />
              <span>Uploaded {uploadState.file.name}</span>
            </div>
            <button
              type="button"
              className="text-destructive hover:underline disabled:opacity-60"
              disabled={deleteInFlight}
              onClick={async () => {
                if (!uploadState.fileId) return;
                setFileUploads((prev) => ({
                  ...prev,
                  [field.id]: { ...uploadState, status: "deleting" },
                }));
                try {
                  await deleteUploadedFile(field.id, uploadState);
                  setFileUploads((prev) => ({
                    ...prev,
                    [field.id]: { status: "idle" },
                  }));
                  setFormValues((prev) => ({ ...prev, [field.id]: "" }));
                } catch (err) {
                  setFileUploads((prev) => ({
                    ...prev,
                    [field.id]: {
                      ...uploadState,
                      status: "error",
                      error:
                        err instanceof Error
                          ? err.message
                          : "Failed to delete file.",
                    },
                  }));
                }
              }}
            >
              Remove
            </button>
          </div>
        )}
        {uploadState.status === "error" && uploadState.error && (
          <div className="text-sm text-destructive">{uploadState.error}</div>
        )}
      </div>
    );
  };

  const renderTextField = (field: RegistrationFormField, value: unknown) => (
    <Input
      type="text"
      value={typeof value === "string" ? value : ""}
      placeholder={field.placeholder}
      disabled={isFieldDisabled(field)}
      onChange={(e) => handleTextChange(field.id, e.target.value)}
    />
  );

  const renderField = (field: RegistrationFormField) => {
    const value = formValues[field.id];
    const rendererMap: Record<RegistrationFormField["type"], () => ReactNode> =
      {
        textarea: () => renderTextareaField(field, value),
        select: () => renderSelectField(field, value),
        radio: () => renderRadioField(field, value),
        checkbox: () => renderCheckboxField(field, value),
        file: () => renderFileField(field),
        text: () => renderTextField(field, value),
      };

    return (rendererMap[field.type] ?? rendererMap.text)();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitError(null);
    setSuccessMessage(null);

    const errors = validateAll();
    const firstInvalidField = Object.keys(errors)[0];
    if (firstInvalidField) {
      scrollToFormError(firstInvalidField);
      return;
    }

    const hasUploading = Object.values(fileUploads).some(
      (state) => state.status === "uploading" || state.status === "deleting",
    );
    if (hasUploading) {
      setSubmitError("Please wait for file uploads to finish.");
      scrollToFormError();
      return;
    }

    const requiredFileMissing = schema.fields.some(
      (field) =>
        field.type === "file" &&
        !isFieldDisabled(field) &&
        field.required &&
        (fileUploads[field.id]?.status !== "uploaded" ||
          !fileUploads[field.id]?.url),
    );
    if (requiredFileMissing) {
      setSubmitError("Please upload the required file(s) before submitting.");
      scrollToFormError();
      return;
    }

    setSubmitting(true);
    try {
      const payload: RegistrationSubmitRequest = {
        uploadSessionId,
        formData:
          mode === RegistrationFormMode.Edit ? { ...initialValues } : {},
      };

      schema.fields.forEach((field) => {
        if (isProtectedField(field)) return;
        const current = formValues[field.id];

        if (field.type === "file") {
          const uploadState = fileUploads[field.id];
          payload.formData[field.id] = uploadState?.url
            ? {
                fileUrl: uploadState.url,
                fileName: uploadState.file?.name ?? "",
              }
            : null;
          return;
        }

        if (field.type === "checkbox") {
          payload.formData[field.id] = Array.isArray(current) ? current : [];
          return;
        }

        payload.formData[field.id] = current ?? "";
      });

      let response;
      if (mode === RegistrationFormMode.Edit) {
        if (!registrationId) throw new Error("Registration ID is required.");
        response = await publicApi.updateApplication(
          registrationId,
          payload.formData,
        );
      } else {
        response = await publicApi.submitRegistration(slug, payload);
      }
      setSuccessMessage(response.message);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Failed to submit registration. Please try again.",
      );
      scrollToFormError();
    } finally {
      setSubmitting(false);
    }
  };

  const isWideField = (fieldType: RegistrationFormField["type"]) =>
    ["textarea", "checkbox", "file", "radio"].includes(fieldType);

  return (
    <div className="w-full max-w-5xl space-y-8">
      {mode === RegistrationFormMode.Edit && registrationId ? (
        <EditRegistrationHeader event={event} registrationId={registrationId} />
      ) : (
        <InitialRegistrationHeader event={event} />
      )}

      <form id="registration-form" className="space-y-8" onSubmit={handleSubmit}>
        {submitError && (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-base text-destructive">
            {submitError}
          </div>
        )}

        {successMessage ? (
          <div className="space-y-4 rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-base text-emerald-900">
            <div className="inline-flex items-center gap-2 text-xl font-semibold">
              <CircleCheck className="h-5 w-5 text-emerald-600" />
              <span>
                {mode === RegistrationFormMode.Edit
                  ? "Application Updated"
                  : "Registration Submitted"}
              </span>
            </div>
            <p>{successMessage}</p>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-fit"
              onClick={() => {
                globalThis.location.href =
                  mode === RegistrationFormMode.Edit && registrationId
                    ? `/registrations/${registrationId}/manage`
                    : "/events";
              }}
            >
              {mode === RegistrationFormMode.Edit
                ? "Return to Manage Application"
                : "Return to Events"}
            </Button>
          </div>
        ) : (
          <>
            {mode === RegistrationFormMode.Create && !schema.autoAccept && (
              <Alert className="border-primary/30 bg-primary/5 text-primary">
                <CircleAlert className="h-4 w-4 !text-primary" />
                <AlertTitle>
                  This event requires manual approval to attend.
                </AlertTitle>
                <AlertDescription>
                  You will receive an email regarding your acceptance prior to the event.
                </AlertDescription>
              </Alert>
            )}

            {mode === RegistrationFormMode.Create && schema.payment?.zeffyLink && (
              <Alert className="border-amber-300 bg-amber-50 text-amber-900">
                <CircleAlert className="h-4 w-4 !text-amber-700" />
                <AlertTitle className="font-bold">
                  This is a paid event. Pay on Zeffy below before submitting.
                </AlertTitle>
                <AlertDescription className="space-y-2">
                  <p className="font-bold">
                    IMPORTANT: Pay on Zeffy with the SAME email address you enter in this
                    registration form.
                  </p>
                  <p>
                    We find your payment by that email. If the emails don&apos;t match,{" "}
                    <strong>your registration will be rejected</strong> and you can&apos;t submit
                    this form until a payment with that email is found.
                  </p>
                </AlertDescription>
              </Alert>
            )}

            {mode === RegistrationFormMode.Create && schema.payment?.zeffyLink && (
              <div className="space-y-3">
                <p className="text-base font-bold text-amber-900">
                  Step 1: Pay below using the same email you will enter in this form.
                </p>
                <ZeffyEmbed zeffyLink={schema.payment.zeffyLink} />
                <p className="text-base font-bold text-amber-900">
                  Step 2: After paying, fill in the form below with the SAME email you used on
                  Zeffy, then submit.
                </p>
              </div>
            )}

            <FieldSet className="space-y-6">
              <FieldSeparator />
              <FieldGroup className="grid gap-6 md:grid-cols-2">
                {schema.fields.map((field) => {
                  const uploadState = fileUploads[field.id];
                  const combinedErrors = [
                    ...(fieldErrors[field.id]?.map((message) => ({
                      message,
                    })) ?? []),
                    ...(uploadState?.error
                      ? [{ message: uploadState.error }]
                      : []),
                  ];

                  return (
                    <Field
                      key={field.id}
                      id={`registration-field-${field.id}`}
                      className={`gap-2 rounded-lg p-3 ${isWideField(field.type) ? "md:col-span-2" : ""} ${isProtectedField(field) ? "bg-muted/70 text-muted-foreground" : ""}`}
                    >
                      <FieldLabel>
                        <div className="flex items-center gap-1 text-base font-medium text-foreground">
                          <span>{field.label}</span>
                          {field.required && (
                            <span className="text-destructive">*</span>
                          )}
                        </div>
                      </FieldLabel>
                      <FieldContent>
                        {renderField(field)}
                        {field.helperText && (
                          <FieldDescription>
                            {field.helperText}
                          </FieldDescription>
                        )}
                        {field.id === "email" && schema.payment?.zeffyLink && (
                          <FieldDescription className="font-bold text-amber-900">
                            Must be the SAME email you used to pay on Zeffy.
                          </FieldDescription>
                        )}
                        <FieldError errors={combinedErrors} />
                      </FieldContent>
                    </Field>
                  );
                })}
              </FieldGroup>
            </FieldSet>

            <div className="flex flex-col gap-4">
              {mode === RegistrationFormMode.Create && schema.payment?.zeffyLink && (
                <p className="text-base font-bold text-amber-900">
                  Before submitting: make sure you paid on Zeffy with{" "}
                  {typeof formValues.email === "string" && formValues.email.trim()
                    ? formValues.email.trim()
                    : "the email above"}
                  .
                </p>
              )}
              <Button
                type="submit"
                size="lg"
                className="w-full md:w-fit"
                disabled={submitting || isClosed}
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {mode === RegistrationFormMode.Edit
                      ? "Saving..."
                      : "Submitting..."}
                  </span>
                ) : (
                  mode === RegistrationFormMode.Edit
                    ? "Save Changes"
                    : "Submit Registration"
                )}
              </Button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
