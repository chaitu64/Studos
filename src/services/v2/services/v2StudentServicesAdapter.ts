import { v2StudentServicesRepository, type V2ServiceInput } from './v2StudentServicesRepository';
import type { StudentService } from '../../homeDiscoveryData';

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
  async createInterestRequest(id: string, message: string) { return v2StudentServicesRepository.createInterestRequest(id, message); },
  async create(input: V2ServiceInput): Promise<StudentService> {
    return v2StudentServicesRepository.createService(input);
  },
  async update(id: string, patch: V2ServiceInput & { isActive?: boolean }, source?: Source) {
    requireV2(source);
    return v2StudentServicesRepository.updateService(id, { ...patch, isAvailable: patch.isActive ?? patch.isAvailable });
  },
  async remove(id: string, source?: Source) { requireV2(source); return v2StudentServicesRepository.removeService(id); },
  async listHomeServices() { return v2StudentServicesRepository.listServices({ limit: 4 }); },
  async listDiscoverable() {
    const pageSize = 50;
    const all: StudentService[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const page = await v2StudentServicesRepository.listServices({ offset, limit: pageSize });
      all.push(...page);
      if (page.length < pageSize) return all;
    }
  },
  async pendingInterestServiceIds() { return v2StudentServicesRepository.pendingInterestServiceIds(); },
  async myServices() { return v2StudentServicesRepository.listMyServices(); },
  async evidenceOptions() { return v2StudentServicesRepository.ownedEvidenceOptions(); },
  async requests(direction: 'sent' | 'received') { return v2StudentServicesRepository.listRequests(direction); },
  async respondToRequest(id: string, status: 'accepted' | 'declined' | 'cancelled') { return v2StudentServicesRepository.transitionRequest(id, status); },
  async openAcceptedConversation(id: string) { return v2StudentServicesRepository.openAcceptedConversation(id); },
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
