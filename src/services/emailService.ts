import apiClient from './apiClient';

// Payload for public contact form
export interface ContactPayload {
  name: string;
  email: string;
  message: string;
}

// Response shape from the server
export interface ContactResponse {
  success: boolean;
  message: string;
}

/**
 * Send a message from the public Contact page
 * POST /api/email/contact
 */
export const sendContactForm = async (
  payload: ContactPayload
): Promise<ContactResponse> => {
  return apiClient<ContactResponse>('/email/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload
  });
};

// Help and contact (/support). Who it is from (name, school, role) is the
// session's: the server fills it in.
export interface TicketPayload {
  /** A topic of lib/supportContact.ts. */
  issueType:    string;
  description:  string;
  /** Where the reply goes. */
  contactEmail: string;
}

// Response shape from the server
export interface TicketResponse {
  success: boolean;
  message: string;
}

/**
 * Submit a support ticket for logged-in users
 * POST /api/email/ticket
 */
export const sendSupportTicket = async (
  payload: TicketPayload
): Promise<TicketResponse> => {
  return apiClient<TicketResponse>('/email/ticket', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payload
  });
};
