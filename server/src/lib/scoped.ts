import { FilterQuery, HydratedDocument, Model, RootFilterQuery, UpdateQuery } from "mongoose";
import { AppError } from "./errors.js";

/**
 * Scoped query helper enforcing Rule C1 & C2:
 * [SECURITY] Every query on user-owned data includes userId from the authenticated session.
 * Never accept userId from the client or from LLM output.
 * Accessing another user's resource must return 404, not 403.
 */
export class ScopedModel<T> {
  constructor(
    private readonly model: Model<T>,
    private readonly userId: string
  ) {
    if (!userId) {
      throw AppError.unauthenticated("Authentication required for scoped access");
    }
  }

  private scopeFilter(filter: FilterQuery<T> = {}): RootFilterQuery<T> {
    return {
      ...filter,
      userId: this.userId,
    } as RootFilterQuery<T>;
  }

  find(filter: FilterQuery<T> = {}) {
    return this.model.find(this.scopeFilter(filter));
  }

  findOne(filter: FilterQuery<T>) {
    return this.model.findOne(this.scopeFilter(filter));
  }

  async findById(id: string): Promise<HydratedDocument<T>> {
    const doc = await this.model.findOne(this.scopeFilter({ _id: id } as unknown as FilterQuery<T>));
    if (!doc) {
      throw AppError.notFound("Resource not found");
    }
    return doc;
  }

  async findOneAndUpdate(filter: FilterQuery<T>, update: UpdateQuery<T>, options: { new?: boolean; lean?: boolean } = {}): Promise<HydratedDocument<T>> {
    const doc = await this.model.findOneAndUpdate(this.scopeFilter(filter), update, {
      ...options,
      new: options.new ?? true,
    });
    if (!doc) {
      throw AppError.notFound("Resource not found");
    }
    return doc;
  }

  async findByIdAndUpdate(id: string, update: UpdateQuery<T>, options: { new?: boolean; lean?: boolean } = {}): Promise<HydratedDocument<T>> {
    return this.findOneAndUpdate({ _id: id } as unknown as FilterQuery<T>, update, options);
  }

  async findByIdAndDelete(id: string): Promise<HydratedDocument<T>> {
    const doc = await this.model.findOneAndDelete(this.scopeFilter({ _id: id } as unknown as FilterQuery<T>));
    if (!doc) {
      throw AppError.notFound("Resource not found");
    }
    return doc;
  }

  countDocuments(filter: FilterQuery<T> = {}) {
    return this.model.countDocuments(this.scopeFilter(filter));
  }
}

export function scoped<T>(model: Model<T>, userId: string): ScopedModel<T> {
  return new ScopedModel(model, userId);
}
