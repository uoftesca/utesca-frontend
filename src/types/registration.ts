export type RegistrationFieldType =
    | 'text'
    | 'textarea'
    | 'select'
    | 'radio'
    | 'checkbox'
    | 'file';

export enum RegistrationFormMode {
    Create = 'create',
    Edit = 'edit',
}

export interface RegistrationFieldValidation {
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    maxSize?: number;
    allowedTypes?: string[];
}

export interface RegistrationFormField {
    id: string;
    type: RegistrationFieldType;
    label: string;
    placeholder?: string;
    required?: boolean;
    options?: string[];
    helperText?: string;
    validation?: RegistrationFieldValidation;
}

export interface RegistrationFormSchema {
    autoAccept?: boolean;
    fields: RegistrationFormField[];
    editable?: string[];
    payment?: { zeffyLink: string } | null; // present only on paid events
}

export interface UploadFileRequest {
    uploadSessionId: string;
    fieldName: string;
    fileUrl: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    eventId: string;
}

export interface UploadFileResponse {
    success: boolean;
    fileId: string;
}

export interface UploadFileDeleteRequest {
    uploadSessionId: string;
    fieldName: string;
}

export interface RegistrationSubmitRequest {
    formData: Record<string, unknown>;
    uploadSessionId: string;
}

export interface RegistrationSubmitResponse {
    success: boolean;
    registrationId: string;
    message: string;
}

export interface RegistrationSummary {
    id: string;
    status: string;
    email?: string | null;
    submittedAt?: string;
    confirmedAt?: string | null;
}

export interface ManagementSessionResponse {
    success: boolean;
    registration: RegistrationSummary;
}

export interface ManagementActionResponse {
    success: boolean;
    status: string;
    message: string;
}

export interface EditableApplicationResponse {
    registration: RegistrationSummary & {
        eventId: string;
        formData: Record<string, unknown>;
    };
    event: PublicEventDetail;
}

export interface PublicEventDetail {
    id: string;
    slug: string;
    title: string;
    description?: string | null;
    dateTime: string | null;
    endDateTime?: string | null;
    location?: string | null;
    registrationDeadline?: string | null;
    registrationFormSchema?: RegistrationFormSchema | null;
}

// RSVP Types
export type RsvpStatus = 'accepted' | 'confirmed' | 'not_attending';

export interface RsvpEventDetails {
    title: string;
    dateTime: string | null;
    endDateTime: string | null;
    location: string | null;
    description: string | null;
}

export interface RsvpRegistrationDetails {
    status: RsvpStatus;
    submittedAt: string;
    confirmedAt: string | null;
}

export interface RsvpDetailsResponse {
    event: RsvpEventDetails;
    registration: RsvpRegistrationDetails;
    currentStatus: RsvpStatus;
    canConfirm: boolean;
    canDecline: boolean;
    isFinal: boolean;
    eventHasPassed: boolean;
}

export interface RsvpConfirmResponse {
    success: boolean;
    message: string;
    event: {
        title: string | null;
        dateTime: string | null;
        endDateTime?: string | null;
        location: string | null;
    };
}

export interface RsvpDeclineResponse {
    success: boolean;
    status: RsvpStatus;
    message: string;
    final: boolean;
}
