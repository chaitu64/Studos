import type { StudentService } from '../../homeDiscoveryData';
import { requireServicePrice } from '../../../utils/serviceListing';
import { v2StudentServicesRepository } from './v2StudentServicesRepository';

type Source = 'legacy' | 'v2';
function requireV2(source?: Source) { if (source === 'legacy') throw new Error('Historical service IDs cannot be used for V2 operations.'); }
export const studentServicesService = {
  async savedRows(source?: Source) { requireV2(source); return v2StudentServicesRepository.getSavedServiceRows(); },
  async savedState(id: string, source?: Source) { requireV2(source); return (await v2StudentServicesRepository.getSavedServiceRows()).some((row) => row.service_id === id); },
  async toggleSaved(id: string, source?: Source) {
    requireV2(source);
    return (await this.savedState(id, 'v2')) ? v2StudentServicesRepository.unsaveService(id) : v2StudentServicesRepository.saveService(id);
  },
  async getById(id: string, source?: Source) { requireV2(source); return v2StudentServicesRepository.getServiceById(id); },
  async create(input: { title: string; description: string; categoryId: string; priceFrom?: number | null; visibility?: 'public' | 'private' | 'institution' }): Promise<StudentService> {
    return v2StudentServicesRepository.createService({ ...input, priceFrom: requireServicePrice(input.priceFrom) });
  },
  async update(id: string, patch: { title: string; description: string; categoryId: string; priceFrom?: number | null; isActive: boolean; visibility?: 'public' | 'private' | 'institution' }, source?: Source) {
    requireV2(source);
    const priceFrom = requireServicePrice(patch.priceFrom);
    return v2StudentServicesRepository.updateService(id, { ...patch, priceFrom, pricingType: priceFrom === 0 ? 'free' : 'fixed' });
  },
  async remove(id: string, source?: Source) { requireV2(source); return v2StudentServicesRepository.removeService(id); },
  async listHomeServices() { return v2StudentServicesRepository.listServices({ limit: 4 }); },
  async listDiscoverable() { return v2StudentServicesRepository.listServices(); },
  async list(options: { providerId?: string; ids?: string[]; limit?: number; offset?: number; includeInactive?: boolean; source?: Source } = {}) {
    requireV2(options.source);
    if (options.ids?.length === 0) return [];
    if (options.ids) {
      const rows = await Promise.all(options.ids.map((id) => v2StudentServicesRepository.getServiceById(id)));
      return rows.filter((row): row is NonNullable<typeof row> => Boolean(row));
    }
    if (options.providerId) return v2StudentServicesRepository.listServices({ authorId: options.providerId, offset: options.offset, limit: options.limit });
    return v2StudentServicesRepository.listServices({ offset: options.offset, limit: options.limit });
  },
};
