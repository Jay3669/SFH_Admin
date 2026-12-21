import { useState } from "react";
import { Dialog } from "@mui/material";
import { Utensils } from "lucide-react";
import { AppTooltip } from "../../components/common/Tooltip/AppTooltip";
import { Icon } from "../../components/common/Icon/Icon";
import type { MenuItem, Recipe } from "./production.types";

export type MenuGroupCard = {
    id: string;
    name: string;
    category: string;
    displayOrder: number;
    isVegetarian?: boolean;
    description: string | null;
    imageUrl: string | null;
    variants: MenuItem[];
};

type MenuItemsCatalogProps = {
    groups: MenuGroupCard[];
    recipes: Recipe[];
    canManage: boolean;
    saving: boolean;
    onEdit: (item: MenuItem) => void;
    onToggle: (item: MenuItem) => void;
    onDelete: (item: MenuItem) => void;
};

const moneyText = (value: number | string) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format(Number(value));

export function MainMenuCard({
    group,
    onClick,
}: {
    group: MenuGroupCard;
    onClick: () => void;
}) {
    const activeVariantCount = group.variants.filter((variant) => variant.isActive).length;
    const prices = group.variants.map((variant) => Number(variant.price));
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const optionCount = group.variants.length;

    return (
        <button
            className="menu-group-card"
            type="button"
            onClick={onClick}
            aria-haspopup="dialog"
            aria-label={`View ${group.name}, ${optionCount} menu option${optionCount === 1 ? "" : "s"}`}
        >
            <span className="menu-group-card-media">
                {group.imageUrl ? (
                    <img
                        src={group.imageUrl}
                        alt=""
                        onError={(event) => {
                            event.currentTarget.hidden = true;
                        }}
                    />
                ) : (
                    <Utensils aria-hidden="true" size={34} />
                )}
            </span>
            <span className="menu-group-card-body">
                <span className="menu-group-card-meta">
                    <span className="menu-group-category">{group.category}</span>
                    {group.isVegetarian !== undefined && (
                        <span className="menu-group-diet">
                            <img
                                src={group.isVegetarian ? "/images/veg.png" : "/images/nonveg.png"}
                                alt={group.isVegetarian ? "Vegetarian" : "Non-vegetarian"}
                            />
                        </span>
                    )}
                </span>
                <span className="menu-group-card-title">{group.name}</span>
                <span className="menu-group-card-description">
                    {group.description || "Explore the available menu options."}
                </span>
                <span className="menu-group-card-footer">
                    <span>{activeVariantCount} of {group.variants.length} available</span>
                    <strong>
                        {minPrice === maxPrice
                            ? moneyText(minPrice)
                            : `${moneyText(minPrice)} – ${moneyText(maxPrice)}`}
                    </strong>
                </span>
            </span>
        </button>
    );
}

function SubMenuCard({
    item,
    hasRecipe,
    selected,
    canManage,
    saving,
    onSelect,
    onEdit,
    onToggle,
    onDelete,
}: {
    item: MenuItem;
    hasRecipe: boolean;
    selected: boolean;
    canManage: boolean;
    saving: boolean;
    onSelect: () => void;
    onEdit: () => void;
    onToggle: () => void;
    onDelete: () => void;
}) {
    const itemName = item.variantName || item.group?.name || item.name;

    return (
        <article className={`menu-variant-card${selected ? " is-selected" : ""}`}>
            <button
                className="menu-variant-select"
                type="button"
                aria-pressed={selected}
                onClick={onSelect}
            >
                <span className="menu-variant-card-top">
                    <span className="menu-variant-type">
                        {item.fulfillmentType === "stock" ? "Stock-backed" : "Prepared"}
                    </span>
                    <span className={`production-status ${item.isActive ? "status-active" : "status-inactive"}`}>
                        {item.isActive ? "Available" : "Inactive"}
                    </span>
                </span>
                <span className="menu-variant-card-visual">
                    {item.imageUrl ? (
                        <img
                            src={item.imageUrl}
                            alt=""
                            onError={(event) => {
                                event.currentTarget.hidden = true;
                            }}
                        />
                    ) : (
                        <Utensils aria-hidden="true" size={22} />
                    )}
                </span>
                <span className="menu-variant-card-name">{itemName}</span>
                <strong className="menu-variant-price">{moneyText(item.price)}</strong>
                <span className="menu-variant-meta">
                    Code: {item.itemCode}
                    {item.fulfillmentType === "prepared"
                        ? ` · ${hasRecipe ? "Recipe linked" : "Recipe needed"}`
                        : " · Deducted from stock on sale"}
                </span>
                <span className="menu-variant-selection">
                    {selected ? "Selected" : "Select option"}
                </span>
            </button>
            {canManage && (
                <div className="menu-management-actions menu-variant-actions">
                    <AppTooltip title={`Edit ${itemName}`}>
                        <button
                            type="button"
                            aria-label={`Edit ${itemName}`}
                            onClick={onEdit}
                            disabled={saving}
                        >
                            <Icon name="edit" size={14} />
                        </button>
                    </AppTooltip>
                    <AppTooltip title={item.isActive ? "Deactivate variant" : "Activate variant"}>
                        <button
                            type="button"
                            aria-label={`${item.isActive ? "Deactivate" : "Activate"} ${itemName}`}
                            aria-pressed={item.isActive}
                            onClick={onToggle}
                            disabled={saving}
                        >
                            <Icon name={item.isActive ? "deactivate" : "activate"} size={14} />
                        </button>
                    </AppTooltip>
                    <AppTooltip title={`Delete ${itemName}`}>
                        <button
                            className="menu-management-danger"
                            type="button"
                            aria-label={`Delete ${itemName}`}
                            onClick={onDelete}
                            disabled={saving}
                        >
                            <Icon name="delete" size={14} />
                        </button>
                    </AppTooltip>
                </div>
            )}
        </article>
    );
}

export function SubMenuDialog({
    group,
    canManage,
    saving,
    recipes,
    onClose,
    onAddVariant,
    onEdit,
    onToggle,
    onDelete,
}: MenuItemsCatalogProps & {
    group: MenuGroupCard;
    onClose: () => void;
    onAddVariant: () => void;
}) {
    const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);

    return (
        <Dialog
            open
            fullWidth
            maxWidth="lg"
            scroll="paper"
            className="menu-group-dialog"
            onClose={onClose}
            aria-labelledby="menu-group-dialog-title"
            aria-describedby="menu-group-dialog-description"
        >
            <section className="menu-group-dialog-content">
                <header className="menu-group-dialog-header">
                    <div className="menu-group-dialog-identity">
                        <span className="menu-group-dialog-icon">
                            {group.imageUrl ? (
                                <img
                                    src={group.imageUrl}
                                    alt=""
                                    onError={(event) => {
                                        event.currentTarget.hidden = true;
                                    }}
                                />
                            ) : (
                                <Utensils aria-hidden="true" size={25} />
                            )}
                        </span>
                        <div>
                            <p className="eyebrow">
                                {group.category} · {group.variants.length} {group.variants.length === 1 ? "option" : "options"}
                            </p>
                            <h2 id="menu-group-dialog-title">{group.name}</h2>
                            <p id="menu-group-dialog-description">
                                {group.description || "Choose from the available options below."}
                            </p>
                        </div>
                    </div>
                    <div className="menu-group-dialog-actions">
                        {canManage && (
                            <button
                                type="button"
                                className="production-button production-button-secondary menu-group-add-variant"
                                onClick={onAddVariant}
                                disabled={saving}
                            >
                                <Icon name="add" size={15} /> Add variant
                            </button>
                        )}
                        <button
                            type="button"
                            className="production-modal-close"
                            onClick={onClose}
                            aria-label="Close dialog"
                        >
                            <Icon name="close" size={18} />
                        </button>
                    </div>
                </header>
                <div className="menu-variant-grid">
                    {group.variants.map((item) => (
                        <SubMenuCard
                            key={item.id}
                            item={item}
                            hasRecipe={recipes.some((recipe) => recipe.menuItem?.id === item.id)}
                            selected={selectedVariantId === item.id}
                            canManage={canManage}
                            saving={saving}
                            onSelect={() => setSelectedVariantId(item.id)}
                            onEdit={() => onEdit(item)}
                            onToggle={() => onToggle(item)}
                            onDelete={() => onDelete(item)}
                        />
                    ))}
                </div>
            </section>
        </Dialog>
    );
}

export default function MenuItemsCatalog(props: MenuItemsCatalogProps) {
    const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
    const selectedGroup = props.groups.find((group) => group.id === selectedGroupId) ?? null;

    const closeDialog = () => setSelectedGroupId(null);
    const editVariant = (item: MenuItem) => {
        closeDialog();
        props.onEdit(item);
    };

    return (
        <>
            <div className="menu-group-grid">
                {props.groups.map((group) => (
                    <MainMenuCard
                        key={group.id}
                        group={group}
                        onClick={() => setSelectedGroupId(group.id)}
                    />
                ))}
                {props.groups.length === 0 && (
                    <div className="production-empty production-menu-empty menu-group-empty">
                        Add menu items to start building your menu.
                    </div>
                )}
            </div>
            {selectedGroup && (
                <SubMenuDialog
                    {...props}
                    group={selectedGroup}
                    onClose={closeDialog}
                    onAddVariant={() => editVariant(selectedGroup.variants[0])}
                    onEdit={editVariant}
                />
            )}
        </>
    );
}
