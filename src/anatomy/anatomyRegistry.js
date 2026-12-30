
/**
 * NEUROPATH 4.0
 * Central Anatomy Registry
 *
 * Purpose:
 * Organises anatomical modules, model paths,
 * and currently available structures.
 */

export const ANATOMY_MODULES = {
    wholeBrain: {
        id: "whole_brain",
        name: "Whole Brain",
        description: "Complete 3D overview of the human brain.",
        model: "/models/brain-nih3d.glb",
        status: "available",
        structures: []
    },

    brainstem: {
        id: "brainstem",
        name: "Brainstem",
        description: "Interactive exploration of brainstem anatomy.",
        model: "/models/brainstem.glb",
        status: "available",

        structures: [
            {
                id: "midbrain",
                name: "Midbrain",
                status: "available"
            },
            {
                id: "pons",
                name: "Pons",
                status: "available"
            },
            {
                id: "medulla",
                name: "Medulla Oblongata",
                status: "available"
            },
            {
                id: "cerebral_aqueduct",
                name: "Cerebral Aqueduct",
                status: "available"
            }
        ]
    },

    cerebrum: {
        id: "cerebrum",
        name: "Cerebrum",
        description: "Major cerebral regions and their subdivisions.",
        status: "planned",
        structures: []
    },

    cerebellum: {
        id: "cerebellum",
        name: "Cerebellum",
        status: "planned",
        structures: []
    },

    diencephalon: {
        id: "diencephalon",
        name: "Diencephalon",
        status: "planned",
        structures: []
    },

    limbicSystem: {
        id: "limbic_system",
        name: "Limbic System",
        status: "planned",
        structures: []
    },

    basalGanglia: {
        id: "basal_ganglia",
        name: "Basal Ganglia",
        status: "planned",
        structures: []
    },

    ventricularSystem: {
        id: "ventricular_system",
        name: "Ventricular System",
        status: "planned",
        structures: []
    }
};


/**
 * Get all anatomical modules.
 */
export function getAllModules() {
    return Object.values(ANATOMY_MODULES);
}


/**
 * Get currently available modules.
 */
export function getAvailableModules() {
    return getAllModules().filter(
        module => module.status === "available"
    );
}


/**
 * Find a module using its ID.
 */
export function getModuleById(id) {
    return getAllModules().find(
        module => module.id === id
    ) || null;
}


/**
 * Find a structure inside a module.
 */
export function getStructureById(moduleId, structureId) {
    const module = getModuleById(moduleId);

    if (!module) return null;

    return module.structures.find(
        structure => structure.id === structureId
    ) || null;
}
