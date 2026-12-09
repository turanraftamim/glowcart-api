import type { Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../utils/AppError.js';
import { evaluateOffer } from '../services/pricing.service.js';

// Upload offer image (Admin only)
export const uploadOfferImage = async (req: Request, res: Response): Promise<void> => {
  try {
    const file = req.file as any;

    if (!file) {
      res.status(400).json({ error: 'No image uploaded' });
      return;
    }

    // Cloudinary storage stores the URL - prefer secure_url (HTTPS)
    const imageUrl = file.secure_url || file.path || file.url;


    if (!imageUrl) {
      res.status(500).json({ error: 'Failed to get uploaded file URL' });
      return;
    }

    res.status(200).json({
      message: 'Image uploaded successfully',
      url: imageUrl,
    });
  } catch (error) {
    console.error('Upload offer image error:', error);
    res.status(500).json({ error: 'Failed to upload image' });
  }
};

// Get all active offers for homepage
export const getActiveOffers = async (req: Request, res: Response): Promise<void> => {
  try {
    const now = new Date();

    const offers = await prisma.offer.findMany({
      where: {
        status: 'ACTIVE',
        displayOnHomepage: true,
        startDate: { lte: now },
        endDate: { gte: now },
      },
      include: {
        OfferProduct: {
          include: {
            Product: true,
          },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    res.json(offers);
  } catch (error) {
    console.error('Error fetching active offers:', error);
    res.status(500).json({ error: 'Failed to fetch offers' });
  }
};

// Get all offers (Admin)
export const getAllOffers = async (req: Request, res: Response): Promise<void> => {
  try {
    const { type, status } = req.query;

    const where: any = {};

    if (type) {
      where.type = type;
    }

    if (status) {
      where.status = status;
    }

    const offers = await prisma.offer.findMany({
      where,
      include: {
        OfferProduct: {
          include: {
            Product: true,
          },
        },
      },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    res.json(offers);
  } catch (error) {
    console.error('Error fetching offers:', error);
    res.status(500).json({ error: 'Failed to fetch offers' });
  }
};

// Get offer by ID
export const getOfferById = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as Record<string, string>;

    if (!id) {
      res.status(400).json({ error: 'Offer ID is required' });
      return;
    }

    const offer = await prisma.offer.findUnique({
      where: { id },
      include: {
        OfferProduct: {
          include: {
            Product: true,
          },
        },
      },
    });

    if (!offer) {
      res.status(404).json({ error: 'Offer not found' });
      return;
    }

    res.json(offer);
  } catch (error) {
    console.error('Error fetching offer:', error);
    res.status(500).json({ error: 'Failed to fetch offer' });
  }
};

// Create offer (Admin)
export const createOffer = async (req: Request, res: Response): Promise<void> => {
  try {
    const offerData = req.body;
    const { productIds, ...restData } = offerData;

    // Convert date strings to Date objects
    const offer = await prisma.offer.create({
      data: {
        ...restData,
        startDate: new Date(offerData.startDate),
        endDate: new Date(offerData.endDate),
      },
    });

    // Create OfferProduct relationships if productIds are provided
    if (productIds && Array.isArray(productIds) && productIds.length > 0) {
      await prisma.offerProduct.createMany({
        data: productIds.map((productId: string) => ({
          offerId: offer.id,
          productId,
        })),
      });
    }

    // Fetch the created offer with products
    const offerWithProducts = await prisma.offer.findUnique({
      where: { id: offer.id },
      include: {
        OfferProduct: {
          include: {
            Product: true,
          },
        },
      },
    });

    res.status(201).json(offerWithProducts);
  } catch (error: any) {
    console.error('Error creating offer:', error);
    if (error.code === 'P2002') {
      res.status(400).json({ error: 'Offer code already exists' });
      return;
    }
    res.status(500).json({ error: 'Failed to create offer' });
  }
};

// Update offer (Admin)
export const updateOffer = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as Record<string, string>;
    const offerData = req.body;

    if (!id) {
      res.status(400).json({ error: 'Offer ID is required' });
      return;
    }

    const { productIds, ...restData } = offerData;

    // Convert date strings to Date objects if they exist
    const updateData: any = { ...restData };
    if (offerData.startDate) {
      updateData.startDate = new Date(offerData.startDate);
    }
    if (offerData.endDate) {
      updateData.endDate = new Date(offerData.endDate);
    }

    await prisma.offer.update({
      where: { id },
      data: updateData,
    });

    // Update OfferProduct relationships if productIds are provided
    if (productIds !== undefined) {
      // Delete existing relationships
      await prisma.offerProduct.deleteMany({
        where: { offerId: id },
      });

      // Create new relationships
      if (Array.isArray(productIds) && productIds.length > 0) {
        await prisma.offerProduct.createMany({
          data: productIds.map((productId: string) => ({
            offerId: id,
            productId,
          })),
        });
      }
    }

    // Fetch the updated offer with products
    const offerWithProducts = await prisma.offer.findUnique({
      where: { id },
      include: {
        OfferProduct: {
          include: {
            Product: true,
          },
        },
      },
    });

    res.json(offerWithProducts);
  } catch (error: any) {
    console.error('Error updating offer:', error);
    if (error.code === 'P2025') {
      res.status(404).json({ error: 'Offer not found' });
      return;
    }
    if (error.code === 'P2002') {
      res.status(400).json({ error: 'Offer code already exists' });
      return;
    }
    res.status(500).json({ error: 'Failed to update offer' });
  }
};

// Delete offer (Admin)
export const deleteOffer = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as Record<string, string>;

    if (!id) {
      res.status(400).json({ error: 'Offer ID is required' });
      return;
    }

    await prisma.offer.delete({
      where: { id },
    });

    res.json({ message: 'Offer deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting offer:', error);
    if (error.code === 'P2025') {
      res.status(404).json({ error: 'Offer not found' });
      return;
    }
    res.status(500).json({ error: 'Failed to delete offer' });
  }
};

// Apply offer code (preview only — the discount is re-validated server-side when the order is placed)
export const applyOfferCode = async (req: Request, res: Response): Promise<void> => {
  const { code, cartTotal } = req.body as { code: string; cartTotal: number };

  const offer = await prisma.offer.findUnique({ where: { code: code.toUpperCase() } });
  if (!offer) throw AppError.notFound('Invalid offer code');

  const check = evaluateOffer(offer, cartTotal);
  if (!check.ok) throw AppError.badRequest(check.reason);

  res.json({
    valid: true,
    discount: check.discount,
    finalAmount: Math.max(0, cartTotal - check.discount),
    offer: {
      id: offer.id,
      name: offer.name,
      code: offer.code,
      discountType: offer.discountType,
      discountValue: offer.discountValue,
    },
  });
};

// Increment usage count when offer is used
export const incrementOfferUsage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id } = req.params as Record<string, string>;

    if (!id) {
      res.status(400).json({ error: 'Offer ID is required' });
      return;
    }

    const offer = await prisma.offer.update({
      where: { id },
      data: {
        usageCount: {
          increment: 1,
        },
      },
    });

    res.json(offer);
  } catch (error) {
    console.error('Error incrementing offer usage:', error);
    res.status(500).json({ error: 'Failed to update offer' });
  }
};
