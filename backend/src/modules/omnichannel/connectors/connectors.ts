import {
  ConnectorAuthResult,
  ConnectorSyncResult,
  ExternalOrderRecord,
  ExternalProductPayload,
  IMarketplaceConnector,
} from './connector.interface';

class BaseExternalConnector implements IMarketplaceConnector {
  constructor(
    public readonly channelCode: string,
    public readonly displayName: string,
    private readonly requiredEnvKeys: string[],
    private readonly supportsOfficialApi: boolean
  ) {}

  protected hasAllCredentials(): boolean {
    return (
      this.requiredEnvKeys.length > 0 &&
      this.requiredEnvKeys.every((key) => Boolean(process.env[key]?.trim()))
    );
  }

  async connect(): Promise<ConnectorAuthResult> {
    return this.authenticate();
  }

  async authenticate(): Promise<ConnectorAuthResult> {
    if (!this.supportsOfficialApi) {
      return {
        authenticated: false,
        mode: 'CSV_MANUAL_WORKFLOW',
        message: `${this.displayName} operates via structured CSV export/import & manual order reconciliation until partner API access is granted.`,
      };
    }

    if (!this.hasAllCredentials()) {
      return {
        authenticated: false,
        mode: 'PENDING_CREDENTIALS',
        message: `Missing required credentials (${this.requiredEnvKeys.join(', ')}). Use CSV import/export workflows meanwhile.`,
      };
    }

    // Live API token exchange would execute here once verified seller credentials are provided
    return {
      authenticated: false,
      mode: 'PENDING_CREDENTIALS',
      message: `${this.displayName} adapter ready; live token exchange requires verified seller sandbox/production approval.`,
    };
  }

  async fetchProducts(): Promise<ExternalProductPayload[]> {
    return [];
  }

  async publishProduct(_product: ExternalProductPayload): Promise<ConnectorSyncResult> {
    const auth = await this.authenticate();
    return {
      success: false,
      mode: auth.mode,
      itemsProcessed: 0,
      itemsFailed: 0,
      message: auth.message,
    };
  }

  async updateProduct(_product: ExternalProductPayload): Promise<ConnectorSyncResult> {
    const auth = await this.authenticate();
    return {
      success: false,
      mode: auth.mode,
      itemsProcessed: 0,
      itemsFailed: 0,
      message: auth.message,
    };
  }

  async fetchOrders(): Promise<ExternalOrderRecord[]> {
    return [];
  }

  async updateInventory(_sku: string, _availableQty: number): Promise<ConnectorSyncResult> {
    const auth = await this.authenticate();
    return {
      success: false,
      mode: auth.mode,
      itemsProcessed: 0,
      itemsFailed: 0,
      message: auth.message,
    };
  }

  async fetchReturns(): Promise<Array<{ externalOrderId: string; reason: string }>> {
    return [];
  }

  async syncOrderStatus(_externalOrderId: string, _status: string): Promise<ConnectorSyncResult> {
    const auth = await this.authenticate();
    return {
      success: false,
      mode: auth.mode,
      itemsProcessed: 0,
      itemsFailed: 0,
      message: auth.message,
    };
  }

  async getSyncStatus() {
    const hasCredentials = this.hasAllCredentials();
    return {
      status: !this.supportsOfficialApi
        ? 'MANUAL_WORKFLOW'
        : hasCredentials
          ? 'PENDING_VERIFICATION'
          : 'PENDING_SETUP',
      message: !this.supportsOfficialApi
        ? 'CSV & manual reconciliation active'
        : hasCredentials
          ? 'Credentials present; awaiting live verification'
          : `Configure ${this.requiredEnvKeys.join(', ')} to enable API sync`,
      hasCredentials,
    };
  }
}

class NativeWebsiteConnector implements IMarketplaceConnector {
  readonly channelCode = 'website';
  readonly displayName = 'ROOPROOM Website';

  async connect(): Promise<ConnectorAuthResult> {
    return { authenticated: true, mode: 'NATIVE', message: 'Native D2C storefront active' };
  }
  async authenticate(): Promise<ConnectorAuthResult> {
    return this.connect();
  }
  async fetchProducts() {
    return [];
  }
  async publishProduct(): Promise<ConnectorSyncResult> {
    return { success: true, mode: 'NATIVE', itemsProcessed: 1, itemsFailed: 0, message: 'Published natively' };
  }
  async updateProduct(): Promise<ConnectorSyncResult> {
    return { success: true, mode: 'NATIVE', itemsProcessed: 1, itemsFailed: 0, message: 'Updated natively' };
  }
  async fetchOrders() {
    return [];
  }
  async updateInventory(): Promise<ConnectorSyncResult> {
    return { success: true, mode: 'NATIVE', itemsProcessed: 1, itemsFailed: 0, message: 'Central inventory updated' };
  }
  async fetchReturns() {
    return [];
  }
  async syncOrderStatus(): Promise<ConnectorSyncResult> {
    return { success: true, mode: 'NATIVE', itemsProcessed: 1, itemsFailed: 0, message: 'Native order status updated' };
  }
  async getSyncStatus() {
    return { status: 'CONNECTED', message: 'Native storefront connected', hasCredentials: true };
  }
}

const connectorRegistry: Record<string, IMarketplaceConnector> = {
  website: new NativeWebsiteConnector(),
  affiliate: new NativeWebsiteConnector(),
  amazon: new BaseExternalConnector(
    'amazon',
    'Amazon India',
    ['AMAZON_LWA_CLIENT_ID', 'AMAZON_LWA_CLIENT_SECRET', 'AMAZON_REFRESH_TOKEN'],
    true
  ),
  flipkart: new BaseExternalConnector(
    'flipkart',
    'Flipkart',
    ['FLIPKART_APP_ID', 'FLIPKART_APP_SECRET'],
    true
  ),
  meesho: new BaseExternalConnector('meesho', 'Meesho', [], false),
  blinkit: new BaseExternalConnector('blinkit', 'Blinkit', [], false),
  zepto: new BaseExternalConnector('zepto', 'Zepto', [], false),
  meta: new BaseExternalConnector(
    'meta',
    'Instagram & Facebook',
    ['META_ACCESS_TOKEN', 'META_CATALOG_ID'],
    true
  ),
};

export function getConnector(channelCode: string): IMarketplaceConnector {
  return (
    connectorRegistry[channelCode] ||
    new BaseExternalConnector(channelCode, channelCode.toUpperCase(), [], false)
  );
}
