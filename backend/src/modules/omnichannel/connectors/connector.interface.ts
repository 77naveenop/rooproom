export interface ConnectorAuthResult {
  authenticated: boolean;
  mode: 'NATIVE' | 'LIVE_API' | 'CSV_MANUAL_WORKFLOW' | 'PENDING_CREDENTIALS';
  message: string;
}

export interface ConnectorSyncResult {
  success: boolean;
  mode: 'NATIVE' | 'LIVE_API' | 'CSV_MANUAL_WORKFLOW' | 'PENDING_CREDENTIALS';
  itemsProcessed: number;
  itemsFailed: number;
  message: string;
  details?: Record<string, unknown>;
}

export interface ExternalProductPayload {
  sku: string;
  title: string;
  description: string;
  price: number;
  stock: number;
  externalListingId?: string;
}

export interface ExternalOrderRecord {
  externalOrderId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  marketplaceFee?: number;
  shippingCharge?: number;
  status?: string;
  placedAt?: string;
}

export interface IMarketplaceConnector {
  readonly channelCode: string;
  readonly displayName: string;
  connect(): Promise<ConnectorAuthResult>;
  authenticate(): Promise<ConnectorAuthResult>;
  fetchProducts(): Promise<ExternalProductPayload[]>;
  publishProduct(product: ExternalProductPayload): Promise<ConnectorSyncResult>;
  updateProduct(product: ExternalProductPayload): Promise<ConnectorSyncResult>;
  fetchOrders(): Promise<ExternalOrderRecord[]>;
  updateInventory(sku: string, availableQty: number): Promise<ConnectorSyncResult>;
  fetchReturns(): Promise<Array<{ externalOrderId: string; reason: string }>>;
  syncOrderStatus(externalOrderId: string, status: string): Promise<ConnectorSyncResult>;
  getSyncStatus(): Promise<{ status: string; message: string; hasCredentials: boolean }>;
}
