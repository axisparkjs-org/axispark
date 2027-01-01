import { BaseRepository, Repository } from '@axisparkjs/data';
import { Product } from '../entities/product';

@Repository({ entity: Product })
export class ProductRepository extends BaseRepository<Product> {}
